<script lang="ts">
  import { Button } from '@cio/ui/base/button';
  import * as Dialog from '@cio/ui/base/dialog';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { SlideEmbedFrame } from '@cio/ui';
  import MediaPlayer from '@cio/ui/custom/media-player/media-player.svelte';
  import { getOfficeViewerSrc, UPLOADED_SLIDE_PLATFORM } from '@cio/utils/functions';
  import DownloadIcon from '@lucide/svelte/icons/download';

  import UploadedSlideViewer from '$features/course/components/lesson/slide/uploaded-slide-viewer.svelte';
  import { mediaApi } from '$features/media/api';
  import {
    getAssetDisplayName,
    getAssetPreviewKind,
    mapAssetProviderToLessonVideoType,
    type OrganizationAsset
  } from '$features/media/utils';
  import { classroomio } from '$lib/utils/services/api';
  import { t } from '$lib/utils/functions/translations';

  interface Props {
    open?: boolean;
    asset?: OrganizationAsset | null;
    isDownloading?: boolean;
    onDownload?: (asset: OrganizationAsset) => void;
  }

  let { open = $bindable(false), asset = null, isDownloading = false, onDownload = () => {} }: Props = $props();

  let previewUrl = $state<string | null>(null);
  let isLoading = $state(false);
  let requestId = 0;

  const previewKind = $derived(asset ? getAssetPreviewKind(asset) : 'unsupported');
  const title = $derived(asset ? getAssetDisplayName(asset) : '');

  function buildHlsUrl(target: OrganizationAsset): string {
    const built = classroomio.hls[':assetId']['*'].$url({ param: { assetId: target.id } });
    return built.toString().replace(/\/\*$/, '') + '/master.m3u8';
  }

  async function mintHlsCookie(assetId: string): Promise<void> {
    await classroomio.organization.assets[':assetId'].hls.cookie.$post({ param: { assetId } });
  }

  async function resolvePreviewUrl(target: OrganizationAsset): Promise<string | null> {
    if (previewKind === 'unsupported') return null;
    if (previewKind === 'video' && target.hlsManifestKey) return buildHlsUrl(target);
    if (previewKind === 'video' || previewKind === 'audio') return mediaApi.getVideoPlaybackUrl(target);

    return mediaApi.getAssetDownloadUrl(target);
  }

  $effect(() => {
    if (!open || !asset) return;

    const currentRequest = ++requestId;
    const target = asset;

    previewUrl = null;
    isLoading = true;

    resolvePreviewUrl(target)
      .then((url) => {
        if (currentRequest === requestId) previewUrl = url;
      })
      .finally(() => {
        if (currentRequest === requestId) isLoading = false;
      });
  });

  function handleOpenChange(isOpen: boolean) {
    if (isOpen) return;

    requestId += 1;
    previewUrl = null;
    isLoading = false;
  }
</script>

<Dialog.Root bind:open onOpenChange={handleOpenChange}>
  <Dialog.Content class="flex max-h-[95vh] w-[95vw] max-w-6xl! flex-col">
    <Dialog.Header>
      <Dialog.Title class="line-clamp-1 pr-8 break-all">{title}</Dialog.Title>
      {#if asset?.description}
        <Dialog.Description class="line-clamp-2">{asset.description}</Dialog.Description>
      {/if}
    </Dialog.Header>

    {#if asset}
      {@const activeAsset = asset}
      <div class="min-h-0 overflow-y-auto">
        {#if isLoading}
          <Skeleton class="aspect-video w-full" />
        {:else if previewKind === 'unsupported'}
          <div
            class="ui:bg-muted/40 ui:text-muted-foreground flex aspect-video w-full items-center justify-center rounded-md border px-6 text-center text-sm"
          >
            {$t('media_manager.preview.unsupported')}
          </div>
        {:else if !previewUrl}
          <div
            class="ui:bg-muted/40 ui:text-muted-foreground flex aspect-video w-full items-center justify-center rounded-md border px-6 text-center text-sm"
          >
            {$t('media_manager.preview.unavailable')}
          </div>
        {:else if previewKind === 'video'}
          <MediaPlayer
            source={{
              type: mapAssetProviderToLessonVideoType(activeAsset.provider),
              url: previewUrl,
              hls: Boolean(activeAsset.hlsManifestKey),
              metadata: { title, thumbnailUrl: activeAsset.thumbnailUrl ?? undefined }
            }}
            options={{
              width: '100%',
              maxHeight: '75vh',
              controls: true,
              playsinline: true,
              onBeforeHlsLoad: activeAsset.hlsManifestKey ? () => mintHlsCookie(activeAsset.id) : undefined
            }}
          />
        {:else if previewKind === 'pdf'}
          <UploadedSlideViewer
            {title}
            slide={{
              id: activeAsset.id,
              src: previewUrl,
              platform: UPLOADED_SLIDE_PLATFORM,
              key: activeAsset.storageKey ?? activeAsset.id,
              name: title,
              size: activeAsset.byteSize ?? 0,
              fileType: 'pdf',
              assetId: activeAsset.id
            }}
          />
        {:else if previewKind === 'office'}
          <SlideEmbedFrame src={getOfficeViewerSrc(previewUrl)} {title} />
        {:else if previewKind === 'image'}
          <div class="ui:bg-muted/40 flex w-full items-center justify-center overflow-hidden rounded-md border">
            <img src={previewUrl} alt={title} class="max-h-[75vh] w-auto object-contain" />
          </div>
        {:else if previewKind === 'audio'}
          <audio controls preload="metadata" src={previewUrl} class="w-full"></audio>
        {/if}
      </div>

      <Dialog.Footer>
        <Button variant="outline" size="sm" loading={isDownloading} onclick={() => onDownload(activeAsset)}>
          <DownloadIcon size={14} />
          {$t('media_manager.actions.download')}
        </Button>
      </Dialog.Footer>
    {/if}
  </Dialog.Content>
</Dialog.Root>
