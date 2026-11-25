<script lang="ts">
  import BriefcaseIcon from '@lucide/svelte/icons/briefcase';

  interface Props {
    imageUrl: string;
    /** Edge length in pixels. */
    size?: number;
  }

  let { imageUrl, size = 48 }: Props = $props();
</script>

{#if imageUrl}
  <img
    src={imageUrl}
    alt=""
    class="shrink-0 rounded-xl border object-cover"
    style="width: {size}px; height: {size}px"
  />
{:else}
  <span
    class="ui:bg-primary/10 ui:text-primary flex shrink-0 items-center justify-center rounded-xl"
    style="width: {size}px; height: {size}px"
  >
    <BriefcaseIcon size={size * 0.45} class="custom" aria-hidden="true" />
  </span>
{/if}
