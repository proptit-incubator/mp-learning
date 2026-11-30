<script lang="ts">
  import MapPinIcon from '@lucide/svelte/icons/map-pin';

  import { t } from '$lib/utils/functions/translations';

  import {
    OFFICE_AREAS,
    OFFICE_AREA_ORDER,
    OFFICE_BOUNDS,
    OFFICE_PLAN_FURNITURE,
    OFFICE_PLAN_WALLS,
    type OfficeSpotKey
  } from '../scene/office-plan';

  interface Props {
    area: OfficeSpotKey | null;
    /** Where the signed-in person's own desk is on the floor on display, if it is on this floor. */
    homeDesk: { x: number; z: number } | null;
    onTravel: (spot: OfficeSpotKey) => void;
  }

  let { area, homeDesk, onTravel }: Props = $props();

  const WIDTH = OFFICE_BOUNDS.maxX - OFFICE_BOUNDS.minX;
  const DEPTH = OFFICE_BOUNDS.maxZ - OFFICE_BOUNDS.minZ;
  const zones = [...OFFICE_AREA_ORDER]
    .reverse()
    .flatMap((key) => OFFICE_AREAS[key].rects.map((rect, index) => ({ key, rect, id: `${key}-${index}` })));

  let marker = $state<SVGGElement | null>(null);

  /** Moves the "you are here" arrow; called every drawn frame, so it writes to the DOM directly. */
  export function setPose(x: number, z: number, heading: number) {
    marker?.setAttribute('transform', `translate(${x} ${z}) rotate(${(-heading * 180) / Math.PI})`);
  }

  function percent(value: number, total: number): string {
    return `${(value / total) * 100}%`;
  }
</script>

<section class="office-minimap" aria-label={$t('office.map.label')} data-testid="office-minimap">
  <p class="flex items-center gap-1.5 px-1 pb-1.5 text-xs">
    <MapPinIcon class="size-3.5 flex-none text-[#7fd8f2]" aria-hidden="true" />
    <span class="truncate font-semibold" data-testid="office-current-area" data-area={area ?? ''}>
      {area ? $t(`office.travel.spots.${area}`) : ''}
    </span>
  </p>

  <div class="relative overflow-hidden rounded-xl" style="aspect-ratio: {WIDTH} / {DEPTH};">
    <svg
      viewBox="{OFFICE_BOUNDS.minX} {OFFICE_BOUNDS.minZ} {WIDTH} {DEPTH}"
      class="absolute inset-0 h-full w-full"
      aria-hidden="true"
    >
      <rect x={OFFICE_BOUNDS.minX} y={OFFICE_BOUNDS.minZ} width={WIDTH} height={DEPTH} fill="rgb(255 255 255 / 0.07)" />
      {#each zones as zone (zone.id)}
        <rect
          x={zone.rect.minX}
          y={zone.rect.minZ}
          width={zone.rect.maxX - zone.rect.minX}
          height={zone.rect.maxZ - zone.rect.minZ}
          fill={zone.key === area ? 'rgb(95 224 245 / 0.22)' : 'transparent'}
        />
      {/each}
      {#each OFFICE_PLAN_FURNITURE as [x, z, width, depth], index (index)}
        <rect
          x={x - width / 2}
          y={z - depth / 2}
          {width}
          height={depth}
          rx="0.12"
          fill="rgb(255 255 255 / {homeDesk && Math.hypot(x - homeDesk.x, z - homeDesk.z) < 0.1 ? 0.85 : 0.3})"
        />
      {/each}
      {#each OFFICE_PLAN_WALLS as [x1, z1, x2, z2], index (index)}
        <line {x1} y1={z1} {x2} y2={z2} stroke="rgb(255 255 255 / 0.55)" stroke-width="0.1" stroke-linecap="round" />
      {/each}
      <line
        x1={OFFICE_BOUNDS.minX + 0.08}
        y1={OFFICE_BOUNDS.minZ}
        x2={OFFICE_BOUNDS.minX + 0.08}
        y2={OFFICE_BOUNDS.maxZ}
        stroke="#5fe0f5"
        stroke-width="0.16"
      />
      <g bind:this={marker}>
        <path d="M0 0 L-1.9 -3.2 A3.7 3.7 0 0 1 1.9 -3.2 Z" fill="rgb(255 255 255 / 0.22)" />
        <circle r="0.68" fill="#fff" />
        <path d="M0 -0.42 L0.34 0.3 L0 0.12 L-0.34 0.3 Z" fill="#1859f1" />
      </g>
    </svg>

    {#each zones as zone (zone.id)}
      <button
        type="button"
        class="office-minimap-zone"
        style="left: {percent(zone.rect.minX - OFFICE_BOUNDS.minX, WIDTH)}; top: {percent(
          zone.rect.minZ - OFFICE_BOUNDS.minZ,
          DEPTH
        )}; width: {percent(zone.rect.maxX - zone.rect.minX, WIDTH)}; height: {percent(
          zone.rect.maxZ - zone.rect.minZ,
          DEPTH
        )};"
        title={$t('office.map.go_to', { area: $t(`office.travel.spots.${zone.key}`) })}
        aria-label={$t('office.map.go_to', { area: $t(`office.travel.spots.${zone.key}`) })}
        data-testid="office-map-{zone.id}"
        onclick={() => onTravel(zone.key)}
      ></button>
    {/each}
  </div>
</section>

<style>
  .office-minimap {
    width: 19rem;
    border-radius: 1.1rem;
    border: 1px solid rgb(255 255 255 / 0.12);
    background: rgb(15 22 48 / 0.72);
    padding: 0.6rem;
    color: #fff;
    box-shadow: 0 10px 30px rgb(10 16 40 / 0.22);
    backdrop-filter: blur(10px);
  }

  .office-minimap-zone {
    position: absolute;
    cursor: pointer;
    border-radius: 0.3rem;
    transition: background-color 140ms ease;
  }

  .office-minimap-zone:hover,
  .office-minimap-zone:focus-visible {
    background: rgb(255 255 255 / 0.16);
    outline: none;
  }

  @media (prefers-reduced-motion: reduce) {
    .office-minimap-zone {
      transition: none;
    }
  }
</style>
