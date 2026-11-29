<script lang="ts">
  import ArmchairIcon from '@lucide/svelte/icons/armchair';
  import FrameIcon from '@lucide/svelte/icons/frame';
  import LampDeskIcon from '@lucide/svelte/icons/lamp-desk';
  import type { OfficeZoneKey } from '@cio/utils/functions/office-workspace';

  import { OFFICE_RARITY_STYLES } from '../utils/office-utils';

  interface Props {
    assetKey: string;
    zone: string;
    rarity: string;
    variant?: string | null;
    class?: string;
  }

  let { assetKey, zone, rarity, variant = null, class: className = '' }: Props = $props();

  let image = $state<string | null>(null);

  const tileClass = $derived(OFFICE_RARITY_STYLES[rarity]?.tileClass ?? OFFICE_RARITY_STYLES.COMMON.tileClass);
  const FallbackIcon = $derived(zone === 'wall' ? FrameIcon : zone === 'floor' ? ArmchairIcon : LampDeskIcon);

  $effect(() => {
    const request = { assetKey, variant, zone: zone as OfficeZoneKey };
    let isCurrent = true;

    void import('../scene/thumbnails').then(({ renderOfficeThumbnail }) => {
      if (isCurrent) image = renderOfficeThumbnail(request.assetKey, request.variant, request.zone);
    });

    return () => {
      isCurrent = false;
    };
  });
</script>

<div class="flex aspect-square items-center justify-center rounded-xl bg-gradient-to-br {tileClass} {className}">
  {#if image}
    <img src={image} alt="" class="h-full w-full object-contain p-1.5 drop-shadow-sm" draggable="false" />
  {:else}
    <FallbackIcon class="ui:text-muted-foreground size-8" strokeWidth={1.5} aria-hidden="true" />
  {/if}
</div>
