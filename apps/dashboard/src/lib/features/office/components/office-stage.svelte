<script lang="ts">
  import { onMount, type Component } from 'svelte';
  import ArrowDownIcon from '@lucide/svelte/icons/arrow-down';
  import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
  import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
  import ArrowUpIcon from '@lucide/svelte/icons/arrow-up';
  import AwardIcon from '@lucide/svelte/icons/award';
  import BotIcon from '@lucide/svelte/icons/bot';
  import Gamepad2Icon from '@lucide/svelte/icons/gamepad-2';
  import ClipboardListIcon from '@lucide/svelte/icons/clipboard-list';
  import HeadsetIcon from '@lucide/svelte/icons/headset';
  import LibraryIcon from '@lucide/svelte/icons/library';
  import MapPinIcon from '@lucide/svelte/icons/map-pin';
  import MonitorPlayIcon from '@lucide/svelte/icons/monitor-play';
  import PackageOpenIcon from '@lucide/svelte/icons/package-open';
  import { Spinner } from '@cio/ui/base/spinner';
  import { OFFICE_GAME_TABLES, type OfficeGameState, type OfficeGameTable } from '@cio/utils/functions/office-live';
  import type { OfficePlacement, OfficeTemplate, OfficeZoneKey } from '@cio/utils/functions/office-workspace';

  import { t } from '$lib/utils/functions/translations';

  import { OFFICE_SPOT_KEYS } from '../scene/office-plan';
  import type {
    OfficeMarkerId,
    OfficePeer,
    OfficeQuality,
    OfficeScene,
    OfficeSceneItem,
    OfficeSceneView,
    OfficeSeatOccupant,
    OfficeSpotKey,
    OfficeViewpoint
  } from '../scene/office-scene';
  import {
    OFFICE_HOTSPOTS,
    hotspotHasIndicator,
    lookSeedOf,
    type OfficeHotspot,
    type OfficeHotspotId
  } from '../utils/office-utils';
  import type { OfficeColleague, OfficeIndicators, OfficeStageItem } from '../utils/types';

  interface Props {
    template: OfficeTemplate;
    rankKey: string;
    placements: OfficePlacement[];
    inventory: OfficeStageItem[];
    indicators: OfficeIndicators | null;
    /** The bay of this floor that is the signed-in person's own, or null when theirs is on another floor. */
    homeSeat: number | null;
    /** The people whose bays are on this floor, in seat order; the signed-in person can be one of them. */
    seats: OfficeColleague[];
    /** Everyone else in the office right now who is visible on this floor, with what they last said. */
    peers: (OfficePeer & { name: string; says: string | null })[];
    onlineIds: ReadonlySet<string>;
    games: Record<string, OfficeGameState>;
    nameOf: (playerId: string) => string;
    quality: OfficeQuality;
    /** True when an earlier visit on this device ran slowly, so the cheap office is built from the start. */
    wasSlowBefore: boolean;
    viewpoint: OfficeViewpoint;
    isEditing: boolean;
    isPaused: boolean;
    isFocusMode: boolean;
    isMouseLook: boolean;
    selectedId: string | null;
    canPlace: (inventoryId: string, cell: { x: number; y: number }) => boolean;
    onMove: (inventoryId: string, cell: { x: number; y: number }) => void;
    onSelect: (inventoryId: string | null) => void;
    onHotspot: (hotspot: OfficeHotspot) => void;
    onGame: (table: OfficeGameTable) => void;
    onPose: (x: number, z: number, heading: number, isSeated: boolean) => void;
    onAreaChange: (area: OfficeSpotKey) => void;
    onSlowFrames: () => void;
    onLite: () => void;
    onUnavailable: () => void;
  }

  let {
    template,
    rankKey,
    placements,
    inventory,
    indicators,
    homeSeat,
    seats,
    peers,
    onlineIds,
    games,
    nameOf,
    quality,
    wasSlowBefore,
    viewpoint,
    isEditing,
    isPaused,
    isFocusMode,
    isMouseLook,
    selectedId,
    canPlace,
    onMove,
    onSelect,
    onHotspot,
    onGame,
    onPose,
    onAreaChange,
    onSlowFrames,
    onLite,
    onUnavailable
  }: Props = $props();

  const TOUCH_MOVES = [
    { key: 'forward', strafe: 0, forward: 1, icon: ArrowUpIcon, area: 'up' },
    { key: 'left', strafe: -1, forward: 0, icon: ArrowLeftIcon, area: 'left' },
    { key: 'right', strafe: 1, forward: 0, icon: ArrowRightIcon, area: 'right' },
    { key: 'back', strafe: 0, forward: -1, icon: ArrowDownIcon, area: 'down' }
  ] as const;
  const HOTSPOT_ICONS: Record<OfficeHotspotId, Component> = {
    monitor: MonitorPlayIcon,
    headset: HeadsetIcon,
    pinboard: ClipboardListIcon,
    bookshelf: LibraryIcon,
    trophyShelf: AwardIcon,
    buddy: BotIcon,
    drawer: PackageOpenIcon
  };
  const HOTSPOT_LABEL_RANGE = 4.6;
  const HOTSPOT_PIN_RANGE = 9;
  const PLACE_HIDE_RANGE = 3.5;
  const SEAT_LABEL_RANGE = 9;
  const SEAT_PIN_RANGE = 16;
  const PEER_RANGE = 22;
  const PEER_NAME_RANGE = 12;
  const HOTSPOT_EDGE_MARGIN = 64;
  const PLACE_EDGE_MARGIN = 100;
  const TOP_MARGIN = 92;
  const FADE_MS = 170;

  let container = $state<HTMLDivElement | null>(null);
  let canvas = $state<HTMLCanvasElement | null>(null);
  let scene = $state<OfficeScene | null>(null);
  let aimed = $state<{ key: OfficeHotspotId; isInReach: boolean } | null>(null);
  let isFading = $state(false);
  let visitedSeat = $state<number | null>(null);
  let isLocked = $state(false);
  let isLite = $state(false);
  let isLockBroken = $state(false);
  let aimedMarker = $state<OfficeMarkerId | null>(null);

  const markerElements: Partial<Record<OfficeMarkerId, HTMLElement>> = {};
  const distanceElements: Partial<Record<OfficeMarkerId, HTMLElement>> = {};
  const peerElements: Record<string, HTMLElement> = {};
  const isMotionReduced =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sceneItems = $derived(toSceneItems(inventory));

  function toSceneItems(items: OfficeStageItem[]): Map<string, OfficeSceneItem> {
    return new Map(
      items.map((item) => [
        item.id,
        {
          assetKey: item.assetKey,
          zone: item.zone as OfficeZoneKey,
          footprint: item.footprint,
          variants: item.variants
        }
      ])
    );
  }

  const seatOccupants = $derived(
    seats.map(
      (colleague, seat): OfficeSeatOccupant => ({
        seat,
        rankKey: colleague.rankKey,
        lookSeed: lookSeedOf(colleague.profileId),
        placements: colleague.layout.placements,
        items: toSceneItems(colleague.items)
      })
    )
  );

  function initialOf(fullname: string): string {
    return fullname.trim().split(/\s+/).at(-1)?.charAt(0).toUpperCase() ?? '?';
  }

  /** Moves the person instantly behind a short fade, so walls never fly through the camera. */
  function jump(move: (target: OfficeScene) => void) {
    if (!scene) return;
    if (isMotionReduced) {
      move(scene);

      return;
    }

    isFading = true;
    setTimeout(() => {
      if (scene) move(scene);
      isFading = false;
    }, FADE_MS);
  }

  export function travel(spot: OfficeSpotKey) {
    jump((target) => target.teleport(spot));
  }

  /** Takes the person to stand in front of the bay at a seat of this floor. */
  export function visitSeat(seat: number) {
    visitedSeat = seat;
    jump((target) => target.teleportToBay(seat));
  }

  function handleView(view: OfficeSceneView) {
    const width = container?.clientWidth ?? 0;
    for (const marker of view.markers) {
      const element = markerElements[marker.id];
      if (!element) continue;

      const isPlace = marker.id.startsWith('place:');
      const isSeat = marker.id.startsWith('seat:');
      const hideRange = marker.id === 'place:myDesk' ? HOTSPOT_PIN_RANGE : PLACE_HIDE_RANGE;
      const pinRange = isSeat ? SEAT_PIN_RANGE : HOTSPOT_PIN_RANGE;
      const isShown = marker.isOnScreen && (isPlace ? marker.distance > hideRange : marker.distance <= pinRange);
      element.style.display = isShown ? '' : 'none';
      if (!isShown) continue;

      const margin = isPlace ? PLACE_EDGE_MARGIN : HOTSPOT_EDGE_MARGIN;
      const x = Math.min(Math.max(marker.x, margin), Math.max(width - margin, margin));
      const y = Math.max(marker.y, TOP_MARGIN);
      element.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      if (isPlace) distanceElements[marker.id]!.textContent = `${Math.round(marker.distance)} m`;
      else
        element.dataset.range = marker.distance <= (isSeat ? SEAT_LABEL_RANGE : HOTSPOT_LABEL_RANGE) ? 'near' : 'far';
    }

    for (const peer of view.peers) {
      const element = peerElements[peer.id];
      if (!element) continue;

      const isShown = peer.isOnScreen && peer.distance <= PEER_RANGE;
      element.style.display = isShown ? '' : 'none';
      if (!isShown) continue;

      element.style.transform = `translate3d(${peer.x.toFixed(1)}px, ${Math.max(peer.y, TOP_MARGIN).toFixed(1)}px, 0)`;
      element.dataset.range = peer.distance <= PEER_NAME_RANGE ? 'near' : 'far';
    }

    onPose(view.player.x, view.player.z, view.player.heading, view.player.isSeated);
  }

  function trackPeer(element: HTMLElement, id: string) {
    peerElements[id] = element;

    return {
      destroy() {
        delete peerElements[id];
      }
    };
  }

  function useMarker(id: OfficeMarkerId) {
    if (id.startsWith('seat:')) {
      const seat = Number(id.slice('seat:'.length));
      if (seats[seat]) visitSeat(seat);
    }

    const table = OFFICE_GAME_TABLES.find((candidate) => id === `game:${candidate}`);
    if (table) onGame(table);
  }

  function gameHint(game: OfficeGameState | undefined): string {
    const [first, second] = game?.players ?? [null, null];
    if (game?.status === 'playing' && first && second) {
      return $t('office.games.table_playing', { first: nameOf(first), second: nameOf(second) });
    }

    const waiting = game?.status === 'waiting' ? (first ?? second) : null;

    return waiting ? $t('office.games.table_waiting', { name: nameOf(waiting) }) : $t('office.games.table_free');
  }

  function track(element: HTMLElement, entry: { id: OfficeMarkerId; registry: typeof markerElements }) {
    entry.registry[entry.id] = element;

    return {
      destroy() {
        delete entry.registry[entry.id];
      }
    };
  }

  onMount(() => {
    let created: OfficeScene | null = null;
    let isCancelled = false;

    void import('../scene/office-scene').then(
      ({ OfficeScene: SceneClass, isOfficeSceneSupported, isSoftwareRendered }) => {
        if (isCancelled || !canvas || !container) return;
        if (!isOfficeSceneSupported()) {
          onUnavailable();

          return;
        }

        try {
          isLite = wasSlowBefore || isSoftwareRendered();
          if (isLite) onLite();
          created = new SceneClass({
            canvas,
            container,
            template,
            rankKey,
            quality,
            isLite,
            isMotionReduced,
            callbacks: {
              onHotspotActivate: (key) => onHotspot(OFFICE_HOTSPOTS.find((hotspot) => hotspot.key === key)!),
              onHotspotHover: (key, isInReach) => (aimed = key ? { key, isInReach } : null),
              onItemSelect: (inventoryId) => onSelect(inventoryId),
              onItemMove: (inventoryId, cell) => onMove(inventoryId, cell),
              canPlace: (inventoryId, cell) => canPlace(inventoryId, cell),
              onView: handleView,
              onAreaChange: (area) => onAreaChange(area),
              onSlowFrames: () => onSlowFrames(),
              onLockChange: (next) => (isLocked = next),
              onLockUnsupported: () => (isLockBroken = true),
              onMarkerAim: (id) => (aimedMarker = id),
              onMarkerUse: useMarker,
              onContextLost: () => onUnavailable()
            }
          });
          scene = created;
        } catch (error) {
          console.error('MP Office scene could not start:', error);
          onUnavailable();
        }
      }
    );

    return () => {
      isCancelled = true;
      created?.dispose();
    };
  });

  $effect(() => {
    scene?.setLayout(placements, sceneItems);
  });

  $effect(() => {
    scene?.setHome(homeSeat);
  });

  $effect(() => {
    scene?.setSeats(seatOccupants);
  });

  $effect(() => {
    scene?.setPeers(peers);
  });

  $effect(() => {
    scene?.setEditMode(isEditing);
  });

  $effect(() => {
    scene?.select(selectedId);
  });

  $effect(() => {
    scene?.setViewpoint(viewpoint);
  });

  $effect(() => {
    scene?.setPaused(isPaused);
  });

  $effect(() => {
    scene?.setMouseLook(isMouseLook);
  });

  $effect(() => {
    scene?.setQuality(quality, isMotionReduced || isFocusMode);
  });
</script>

<div
  bind:this={container}
  class="absolute inset-0 overflow-hidden"
  data-testid="office-stage"
  data-ready={scene ? 'true' : 'false'}
  data-viewpoint={viewpoint}
  data-aimed={aimed?.isInReach ? aimed.key : ''}
  data-visited-seat={visitedSeat ?? ''}
  data-lite={isLite}
>
  <canvas bind:this={canvas} class="block h-full w-full touch-none" aria-label={$t('office.stage.canvas_label')}
  ></canvas>

  {#if !scene}
    <div class="absolute inset-0 flex items-center justify-center bg-[#dcecf8]" role="status">
      <Spinner class="size-6" />
      <span class="sr-only">{$t('office.loading')}</span>
    </div>
  {/if}

  {#if !isLite}
    <div class="office-vignette" aria-hidden="true"></div>
  {/if}

  {#if scene && !isEditing}
    <div class="office-markers" class:is-quiet={isFocusMode}>
      {#each seats as colleague, seat (colleague.profileId)}
        <div class="office-marker" style="display: none;" use:track={{ id: `seat:${seat}`, registry: markerElements }}>
          <button
            type="button"
            class="office-marker-chip"
            class:is-aimed={aimedMarker === `seat:${seat}`}
            data-online={onlineIds.has(colleague.profileId)}
            data-testid="office-seat-{seat}"
            data-profile={colleague.profileId}
            onclick={() => visitSeat(seat)}
          >
            <span class="office-marker-pin is-person" aria-hidden="true">
              {initialOf(colleague.fullname)}
              {#if onlineIds.has(colleague.profileId)}
                <span class="office-marker-dot is-online"></span>
              {/if}
            </span>
            <span class="office-marker-text">
              <span class="office-marker-label">
                {colleague.fullname}{colleague.isMe ? ` (${$t('office.people.you')})` : ''}
              </span>
              <span class="office-marker-hint">
                {$t('office.people.level', { level: colleague.level })} ·
                {$t(`office.ranks.${colleague.rankKey.toLowerCase()}`)} · {$t('office.people.visit')}
              </span>
            </span>
          </button>
        </div>
      {/each}

      {#each OFFICE_GAME_TABLES as table (table)}
        <div class="office-marker" style="display: none;" use:track={{ id: `game:${table}`, registry: markerElements }}>
          <button
            type="button"
            class="office-marker-chip"
            class:is-aimed={aimedMarker === `game:${table}`}
            data-testid="office-game-{table}"
            data-status={games[table]?.status ?? 'waiting'}
            onclick={() => onGame(table)}
          >
            <span class="office-marker-pin is-game"><Gamepad2Icon class="custom size-4" aria-hidden="true" /></span>
            <span class="office-marker-text">
              <span class="office-marker-label">{$t('office.games.caro')}</span>
              <span class="office-marker-hint">{gameHint(games[table])}</span>
            </span>
          </button>
        </div>
      {/each}

      {#each peers as peer (peer.id)}
        <div class="office-marker" style="display: none;" use:trackPeer={peer.id}>
          <div class="office-peer" data-testid="office-peer-{peer.id}" data-seated={peer.seat !== null}>
            {#if peer.says}
              <p class="office-peer-bubble" data-testid="office-peer-bubble">{peer.says}</p>
            {/if}
            <p class="office-peer-name"><span class="office-peer-dot" aria-hidden="true"></span>{peer.name}</p>
          </div>
        </div>
      {/each}

      {#each OFFICE_HOTSPOTS as hotspot (hotspot.key)}
        {@const Icon = HOTSPOT_ICONS[hotspot.key]}
        {@const isAimed = aimed?.key === hotspot.key}
        <div class="office-marker" style="display: none;" use:track={{ id: hotspot.key, registry: markerElements }}>
          <button
            type="button"
            class="office-marker-chip"
            class:is-aimed={isAimed}
            data-testid="office-marker-{hotspot.key}"
            onclick={() => scene?.useHotspot(hotspot.key)}
          >
            <span class="office-marker-pin">
              <Icon class="custom size-4" aria-hidden="true" />
              {#if hotspotHasIndicator(hotspot.key, indicators)}
                <span class="office-marker-dot" aria-label={$t('office.hotspots.has_update')}></span>
              {/if}
            </span>
            <span class="office-marker-text">
              <span class="office-marker-label">{$t(hotspot.labelKey)}</span>
              <span class="office-marker-hint">{$t(hotspot.hintKey)}</span>
            </span>
            {#if isAimed && aimed?.isInReach}
              <kbd class="office-marker-key">E</kbd>
            {/if}
          </button>
        </div>
      {/each}

      {#each OFFICE_SPOT_KEYS as spot (spot)}
        <div class="office-marker" style="display: none;" use:track={{ id: `place:${spot}`, registry: markerElements }}>
          <button
            type="button"
            class="office-marker-chip is-place"
            data-testid="office-place-{spot}"
            onclick={() => travel(spot)}
          >
            <MapPinIcon class="custom size-3.5 flex-none text-[#7fd8f2]" aria-hidden="true" />
            <span class="office-marker-label">{$t(`office.travel.spots.${spot}`)}</span>
            <span
              class="text-[0.68rem] text-white/65 tabular-nums"
              use:track={{ id: `place:${spot}`, registry: distanceElements }}
            ></span>
          </button>
        </div>
      {/each}
    </div>

    {#if viewpoint === 'first'}
      <span
        class="office-crosshair"
        class:is-active={aimed !== null || aimedMarker !== null}
        class:is-locked={isLocked}
        aria-hidden="true"
      ></span>
    {/if}

    {#if isLockBroken && isMouseLook && !isFocusMode}
      <p class="office-lock-hint" data-testid="office-lock-broken">{$t('office.stage.lock_unsupported')}</p>
    {:else if isMouseLook && !isFocusMode}
      <p class="office-lock-hint" data-locked={isLocked}>
        {$t(isLocked ? 'office.stage.unlock_hint' : 'office.stage.lock_hint')}
      </p>
    {/if}

    <div class="office-dpad" role="group" aria-label={$t('office.stage.move_label')}>
      {#each TOUCH_MOVES as move (move.key)}
        {@const Icon = move.icon}
        <button
          type="button"
          class="office-dpad-key"
          style="grid-area: {move.area};"
          aria-label={$t(`office.stage.move.${move.key}`)}
          onpointerdown={() => scene?.setTouchMove(move.strafe, move.forward)}
          onpointerup={() => scene?.setTouchMove(0, 0)}
          onpointerleave={() => scene?.setTouchMove(0, 0)}
          onpointercancel={() => scene?.setTouchMove(0, 0)}
        >
          <Icon class="custom size-5" aria-hidden="true" />
        </button>
      {/each}
    </div>
  {/if}

  <div class="office-fade" class:is-on={isFading} aria-hidden="true"></div>
</div>

<style>
  .office-vignette {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background:
      linear-gradient(to bottom, rgb(10 16 40 / 0.26), transparent 16%),
      linear-gradient(to top, rgb(10 16 40 / 0.3), transparent 22%);
  }

  .office-markers {
    position: absolute;
    inset: 0;
    pointer-events: none;
    transition: opacity 200ms ease;
  }

  .office-markers.is-quiet {
    opacity: 0.55;
  }

  .office-marker {
    position: absolute;
    top: 0;
    left: 0;
    will-change: transform;
  }

  .office-marker:hover,
  .office-marker:focus-within {
    z-index: 3;
  }

  .office-marker-chip {
    position: absolute;
    bottom: 0;
    left: 0;
    display: flex;
    max-width: 16rem;
    transform: translateX(-50%);
    align-items: center;
    gap: 0.45rem;
    border-radius: 999px;
    border: 1px solid rgb(255 255 255 / 0.16);
    background: rgb(15 22 48 / 0.78);
    padding: 0.2rem 0.7rem 0.2rem 0.2rem;
    white-space: nowrap;
    color: #fff;
    box-shadow: 0 6px 18px rgb(10 16 40 / 0.28);
    backdrop-filter: blur(8px);
    pointer-events: auto;
    cursor: pointer;
    transition:
      background-color 160ms ease,
      box-shadow 160ms ease,
      transform 160ms ease;
  }

  .office-marker-chip::after {
    content: '';
    position: absolute;
    top: 100%;
    left: 50%;
    height: 0.5rem;
    width: 2px;
    transform: translateX(-50%);
    background: linear-gradient(rgb(255 255 255 / 0.8), transparent);
  }

  .office-marker-chip.is-place {
    padding: 0.3rem 0.7rem 0.3rem 0.55rem;
    background: rgb(15 22 48 / 0.62);
  }

  .office-marker-pin {
    position: relative;
    display: flex;
    height: 1.75rem;
    width: 1.75rem;
    flex: none;
    align-items: center;
    justify-content: center;
    border-radius: 999px;
    background: linear-gradient(140deg, #1859f1, #22a8e6);
  }

  .office-marker-pin.is-person {
    background: linear-gradient(140deg, #f59e0b, #ef6c4d);
    font-size: 0.8rem;
    font-weight: 700;
  }

  .office-marker-pin.is-game {
    background: linear-gradient(140deg, #d82676, #ff8a4c);
  }

  .office-marker-dot.is-online {
    background: #34d399;
  }

  .office-peer {
    position: absolute;
    bottom: 0;
    left: 0;
    display: flex;
    width: max-content;
    max-width: 14rem;
    transform: translateX(-50%);
    flex-direction: column;
    align-items: center;
    gap: 0.2rem;
    pointer-events: none;
  }

  .office-peer-name {
    display: flex;
    align-items: center;
    gap: 0.3rem;
    border-radius: 999px;
    background: rgb(15 22 48 / 0.7);
    padding: 0.1rem 0.5rem;
    font-size: 0.72rem;
    font-weight: 600;
    white-space: nowrap;
    color: #fff;
  }

  .office-peer-dot {
    height: 0.4rem;
    width: 0.4rem;
    border-radius: 999px;
    background: #34d399;
  }

  .office-peer-bubble {
    border-radius: 0.8rem;
    background: #fff;
    padding: 0.3rem 0.6rem;
    font-size: 0.78rem;
    line-height: 1.3;
    overflow-wrap: anywhere;
    color: #161e38;
    box-shadow: 0 6px 18px rgb(10 16 40 / 0.28);
  }

  :global(.office-marker[data-range='far']) .office-peer-name {
    padding: 0.15rem;
    font-size: 0;
  }

  :global(.office-marker[data-range='far']) .office-peer[data-seated='true'] .office-peer-name {
    display: none;
  }

  .office-marker-dot {
    position: absolute;
    top: -1px;
    right: -1px;
    height: 0.55rem;
    width: 0.55rem;
    border-radius: 999px;
    border: 1.5px solid #10162c;
    background: #ff4f9a;
  }

  .office-marker-text {
    display: flex;
    flex-direction: column;
    text-align: left;
    line-height: 1.2;
  }

  .office-marker-label {
    font-size: 0.78rem;
    font-weight: 600;
  }

  .office-marker-hint {
    display: none;
    font-size: 0.7rem;
    color: rgb(255 255 255 / 0.72);
  }

  .office-marker-key {
    display: inline-flex;
    height: 1.35rem;
    min-width: 1.35rem;
    align-items: center;
    justify-content: center;
    border-radius: 0.4rem;
    background: #fff;
    font-family: inherit;
    font-size: 0.7rem;
    font-weight: 700;
    color: #161e38;
  }

  :global(.office-marker[data-range='far']) .office-marker-chip:not(.is-aimed, :hover, :focus-visible) {
    padding: 0.2rem;
  }

  :global(.office-marker[data-range='far'])
    .office-marker-chip:not(.is-aimed, :hover, :focus-visible)
    .office-marker-text {
    display: none;
  }

  .office-marker-chip.is-aimed,
  .office-marker-chip:hover,
  .office-marker-chip:focus-visible {
    z-index: 2;
    transform: translateX(-50%) scale(1.06);
    border-color: rgb(127 216 242 / 0.7);
    background: rgb(15 22 48 / 0.92);
    box-shadow:
      0 0 0 3px rgb(34 195 230 / 0.25),
      0 10px 26px rgb(10 16 40 / 0.4);
    outline: none;
  }

  .office-marker-chip.is-aimed .office-marker-hint,
  .office-marker-chip:hover .office-marker-hint,
  .office-marker-chip:focus-visible .office-marker-hint {
    display: block;
  }

  .office-crosshair {
    position: absolute;
    left: 50%;
    top: 50%;
    height: 6px;
    width: 6px;
    transform: translate(-50%, -50%);
    border-radius: 999px;
    background: rgb(255 255 255 / 0.85);
    box-shadow: 0 0 0 1px rgb(30 43 78 / 0.35);
    pointer-events: none;
    transition:
      transform 160ms ease,
      background-color 160ms ease;
  }

  .office-crosshair.is-locked {
    height: 10px;
    width: 10px;
    border: 2px solid rgb(255 255 255 / 0.95);
    background: transparent;
  }

  .office-lock-hint {
    position: absolute;
    top: 4.6rem;
    left: 50%;
    transform: translateX(-50%);
    border-radius: 999px;
    background: rgb(15 22 48 / 0.6);
    padding: 0.3rem 0.8rem;
    font-size: 0.72rem;
    white-space: nowrap;
    color: rgb(255 255 255 / 0.9);
    pointer-events: none;
    backdrop-filter: blur(6px);
  }

  .office-lock-hint[data-locked='true'] {
    opacity: 0.7;
  }

  .office-crosshair.is-active {
    background: #5fe0f5;
    transform: translate(-50%, -50%) scale(1.8);
  }

  .office-dpad {
    position: absolute;
    bottom: 6.5rem;
    left: 1rem;
    display: none;
    grid-template-areas: '. up .' 'left down right';
    gap: 0.35rem;
  }

  .office-dpad-key {
    display: flex;
    height: 3rem;
    width: 3rem;
    align-items: center;
    justify-content: center;
    border-radius: 999px;
    border: 1px solid rgb(255 255 255 / 0.16);
    background: rgb(15 22 48 / 0.62);
    color: #fff;
    backdrop-filter: blur(8px);
    touch-action: none;
  }

  .office-dpad-key:active {
    background: var(--brand-blue, #1859f1);
  }

  .office-fade {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: #0f1630;
    opacity: 0;
    transition: opacity 170ms ease;
  }

  .office-fade.is-on {
    opacity: 1;
  }

  @media (pointer: coarse) {
    .office-dpad {
      display: grid;
    }

    .office-lock-hint {
      display: none;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .office-crosshair,
    .office-marker-chip,
    .office-markers,
    .office-fade {
      transition: none;
    }
  }
</style>
