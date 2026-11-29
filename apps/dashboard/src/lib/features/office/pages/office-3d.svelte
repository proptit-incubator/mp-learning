<script lang="ts">
  import { onMount, tick } from 'svelte';
  import CircleQuestionMarkIcon from '@lucide/svelte/icons/circle-question-mark';
  import CompassIcon from '@lucide/svelte/icons/compass';
  import EyeIcon from '@lucide/svelte/icons/eye';
  import FocusIcon from '@lucide/svelte/icons/focus';
  import HouseIcon from '@lucide/svelte/icons/house';
  import LayoutDashboardIcon from '@lucide/svelte/icons/layout-dashboard';
  import PaintbrushIcon from '@lucide/svelte/icons/paintbrush';
  import SlidersHorizontalIcon from '@lucide/svelte/icons/sliders-horizontal';
  import StoreIcon from '@lucide/svelte/icons/store';
  import UserIcon from '@lucide/svelte/icons/user';
  import UsersIcon from '@lucide/svelte/icons/users';
  import * as DropdownMenu from '@cio/ui/base/dropdown-menu';
  import { Spinner } from '@cio/ui/base/spinner';

  import { goto } from '$app/navigation';
  import { t } from '$lib/utils/functions/translations';
  import { currentOrg } from '$lib/utils/store/org';
  import { profile } from '$lib/utils/store/user';

  import { officeApi } from '../api/office.svelte';
  import OfficeEditorPanel from '../components/office-editor-panel.svelte';
  import OfficeGuide from '../components/office-guide.svelte';
  import OfficeHud from '../components/office-hud.svelte';
  import OfficeLevelUp from '../components/office-level-up.svelte';
  import OfficeMinimap from '../components/office-minimap.svelte';
  import OfficePeople from '../components/office-people.svelte';
  import OfficeShop from '../components/office-shop.svelte';
  import OfficeStage from '../components/office-stage.svelte';
  import { OFFICE_BAYS, OFFICE_SPOT_KEYS, type OfficeSpotKey } from '../scene/office-plan';
  import type { OfficeQuality, OfficeViewpoint } from '../scene/office-scene';
  import { OfficeSession } from '../store/session.svelte';
  import { OFFICE_HOTSPOTS, hotspotHasIndicator, templateOf, type OfficeHotspot } from '../utils/office-utils';
  import type { OfficeColleague } from '../utils/types';
  import { OFFICE_2D_PATH, markOfficeLanded, setOfficeTrip } from '../utils/view-mode';

  const QUALITY_STORAGE_KEY = 'mp-office-quality';
  const VIEWPOINT_STORAGE_KEY = 'mp-office-viewpoint';
  const GUIDE_STORAGE_KEY = 'mp-office-guide-seen';
  const MOUSE_LOOK_STORAGE_KEY = 'mp-office-mouse-look';
  const QUALITY_OPTIONS: OfficeQuality[] = ['low', 'medium', 'high'];

  const session = new OfficeSession();
  const editor = session.editor;

  let stage = $state<OfficeStage | null>(null);
  let minimap = $state<OfficeMinimap | null>(null);
  let isFocusMode = $state(false);
  let isMouseLook = $state(true);
  let isGuideOpen = $state(false);
  let isTravelOpen = $state(false);
  let quality = $state<OfficeQuality>('medium');
  let viewpoint = $state<OfficeViewpoint>('first');
  let area = $state<OfficeSpotKey | null>(null);
  let isPeopleOpen = $state(false);
  let floor = $state(0);

  const overview = $derived(session.overview);
  const template = $derived(overview ? templateOf(overview.workspace.layout) : null);
  const isPaused = $derived(
    session.isShopOpen || isPeopleOpen || isTravelOpen || overview?.profile.uncelebratedLevel != null
  );
  const others = $derived(officeApi.colleagues.filter((colleague) => !colleague.isMe));
  const floorCount = $derived(Math.max(1, Math.ceil(others.length / OFFICE_BAYS.length)));
  const seats = $derived(others.slice(floor * OFFICE_BAYS.length, (floor + 1) * OFFICE_BAYS.length));

  function readStored<TValue extends string>(key: string, allowed: readonly TValue[]): TValue | null {
    try {
      const stored = localStorage.getItem(key) as TValue | null;

      return stored && allowed.includes(stored) ? stored : null;
    } catch {
      return null;
    }
  }

  function store(key: string, value: string) {
    try {
      localStorage.setItem(key, value);
    } catch {
      return;
    }
  }

  onMount(() => {
    const isModestDevice = (navigator.hardwareConcurrency ?? 8) <= 4;
    quality = readStored(QUALITY_STORAGE_KEY, QUALITY_OPTIONS) ?? (isModestDevice ? 'low' : 'medium');
    viewpoint = readStored(VIEWPOINT_STORAGE_KEY, ['first', 'third'] as const) ?? 'first';
    isGuideOpen = readStored(GUIDE_STORAGE_KEY, ['1'] as const) === null;
    isMouseLook = readStored(MOUSE_LOOK_STORAGE_KEY, ['on', 'off'] as const) !== 'off';
    markOfficeLanded();
    setOfficeTrip(false);
  });

  $effect(() => {
    session.load($currentOrg.id);
  });

  $effect(() => {
    session.syncDraft();
  });

  $effect(() => {
    if (officeApi.loadState === 'disabled' || officeApi.loadState === 'failed') void goto(OFFICE_2D_PATH);
  });

  function setQuality(next: OfficeQuality) {
    quality = next;
    store(QUALITY_STORAGE_KEY, next);
  }

  function toggleViewpoint() {
    viewpoint = viewpoint === 'first' ? 'third' : 'first';
    store(VIEWPOINT_STORAGE_KEY, viewpoint);
  }

  function setMouseLook(next: boolean) {
    isMouseLook = next;
    store(MOUSE_LOOK_STORAGE_KEY, next ? 'on' : 'off');
  }

  function closeGuide() {
    isGuideOpen = false;
    store(GUIDE_STORAGE_KEY, '1');
  }

  function handleHotspot(hotspot: OfficeHotspot) {
    if (hotspot.href) {
      setOfficeTrip(true);
      void goto(hotspot.href);

      return;
    }

    session.openEditor();
  }

  function floorOf(colleague: OfficeColleague): number | null {
    const index = others.findIndex((other) => other.profileId === colleague.profileId);

    return index < 0 ? null : Math.floor(index / OFFICE_BAYS.length);
  }

  /** Goes to a colleague's bay, switching to the floor it is on first. */
  async function visit(colleague: OfficeColleague) {
    const index = others.findIndex((other) => other.profileId === colleague.profileId);
    if (index < 0) return;

    isPeopleOpen = false;
    floor = Math.floor(index / OFFICE_BAYS.length);
    await tick();
    stage?.visitSeat(index % OFFICE_BAYS.length);
  }

  async function switchToClassic() {
    setOfficeTrip(false);
    await session.chooseViewMode('classic');
    void goto('/lms');
  }

  function handleUnavailable() {
    void goto(`${OFFICE_2D_PATH}?unavailable=1`);
  }

  const SHORTCUTS: Record<string, () => void> = {
    KeyH: () => stage?.travel('myDesk'),
    KeyM: () => (isTravelOpen = !isTravelOpen),
    KeyB: () => (session.isShopOpen = true),
    KeyT: () => session.openEditor(),
    KeyP: () => (isPeopleOpen = true),
    KeyV: toggleViewpoint
  };

  function handleShortcut(event: KeyboardEvent) {
    const target = event.target;
    const isTyping =
      target instanceof HTMLElement &&
      (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
    if (isTyping || isPaused || editor.isActive || event.ctrlKey || event.metaKey || event.altKey) return;

    if (event.key === '?') {
      isGuideOpen = !isGuideOpen;

      return;
    }

    const action = SHORTCUTS[event.code];
    if (!action) return;

    event.preventDefault();
    action();
  }
</script>

<svelte:window onkeydown={handleShortcut} />

{#snippet dockKey(key: string)}
  <kbd class="office-dock-key" aria-hidden="true">{key}</kbd>
{/snippet}

<div class="fixed inset-0 overflow-hidden bg-[#dcecf8]" data-testid="office-page" data-mode="office">
  {#if !overview || !template}
    <div class="flex h-full items-center justify-center" role="status" aria-busy="true">
      <Spinner class="size-6" />
      <span class="sr-only">{$t('office.loading')}</span>
    </div>
  {:else}
    <OfficeStage
      bind:this={stage}
      {template}
      rankKey={overview.profile.rankKey}
      placements={session.placements}
      inventory={overview.inventory}
      {seats}
      indicators={overview.indicators}
      {quality}
      {viewpoint}
      isEditing={editor.isActive}
      {isPaused}
      {isFocusMode}
      {isMouseLook}
      selectedId={editor.selectedId}
      canPlace={(inventoryId, cell) => editor.canMove(inventoryId, cell)}
      onMove={(inventoryId, cell) => editor.move(inventoryId, cell)}
      onSelect={(inventoryId) => (editor.selectedId = inventoryId)}
      onHotspot={handleHotspot}
      onPose={(x, z, heading) => minimap?.setPose(x, z, heading)}
      onAreaChange={(next) => (area = next)}
      onSlowFrames={() => (quality = 'low')}
      onUnavailable={handleUnavailable}
    />

    <header
      class="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-start justify-between gap-2 p-3 sm:p-4"
    >
      <div class="pointer-events-auto transition-opacity {isFocusMode ? 'opacity-50' : ''}">
        <OfficeHud profile={overview.profile} fullname={$profile.fullname ?? ''} tone="glass" />
      </div>

      <div class="office-glass pointer-events-auto ml-auto flex items-center gap-1 rounded-full p-1">
        <button
          type="button"
          class="office-icon-button"
          aria-label={$t('office.actions.help')}
          aria-pressed={isGuideOpen}
          title={$t('office.actions.help')}
          data-testid="office-help"
          onclick={() => (isGuideOpen = !isGuideOpen)}
        >
          <CircleQuestionMarkIcon class="custom size-4.5" aria-hidden="true" />
        </button>

        <DropdownMenu.Root>
          <DropdownMenu.Trigger>
            {#snippet child({ props })}
              <button
                {...props}
                type="button"
                class="office-icon-button"
                aria-label={$t('office.actions.view_options')}
                title={$t('office.actions.view_options')}
                data-testid="office-view-options"
              >
                <SlidersHorizontalIcon class="custom size-4.5" aria-hidden="true" />
              </button>
            {/snippet}
          </DropdownMenu.Trigger>
          <DropdownMenu.Content align="end" class="w-56">
            <DropdownMenu.Label>{$t('office.view.quality_label')}</DropdownMenu.Label>
            <DropdownMenu.RadioGroup value={quality} onValueChange={(value) => setQuality(value as OfficeQuality)}>
              {#each QUALITY_OPTIONS as option (option)}
                <DropdownMenu.RadioItem value={option}>{$t(`office.view.quality.${option}`)}</DropdownMenu.RadioItem>
              {/each}
            </DropdownMenu.RadioGroup>
            <DropdownMenu.Separator />
            <DropdownMenu.CheckboxItem checked={isMouseLook} onCheckedChange={setMouseLook}>
              {$t('office.view.mouse_look')}
            </DropdownMenu.CheckboxItem>
            <DropdownMenu.CheckboxItem checked={isFocusMode} onCheckedChange={(checked) => (isFocusMode = checked)}>
              <FocusIcon class="size-4" />
              {$t('office.view.focus_mode')}
            </DropdownMenu.CheckboxItem>
          </DropdownMenu.Content>
        </DropdownMenu.Root>

        <button type="button" class="office-mode-switch" data-testid="office-switch-classic" onclick={switchToClassic}>
          <LayoutDashboardIcon class="custom size-4" aria-hidden="true" />
          {$t('office.view.switch_to_classic')}
        </button>
      </div>
    </header>

    {#if !editor.isActive}
      <div class="pointer-events-none absolute bottom-4 left-4 hidden md:block {isFocusMode ? 'opacity-50' : ''}">
        <div class="pointer-events-auto">
          <OfficeMinimap bind:this={minimap} {area} onTravel={(spot) => stage?.travel(spot)} />
        </div>
      </div>

      <nav
        class="office-glass absolute bottom-3 left-1/2 flex -translate-x-1/2 items-stretch gap-0.5 rounded-[1.4rem] p-1.5 sm:bottom-4"
        aria-label={$t('office.dock.label')}
        data-testid="office-dock"
      >
        <button
          type="button"
          class="office-dock-item"
          data-testid="office-go-home"
          onclick={() => stage?.travel('myDesk')}
        >
          <HouseIcon class="custom size-5" aria-hidden="true" />
          <span>{$t('office.actions.my_desk')}</span>
          {@render dockKey('H')}
        </button>

        <DropdownMenu.Root bind:open={isTravelOpen}>
          <DropdownMenu.Trigger>
            {#snippet child({ props })}
              <button {...props} type="button" class="office-dock-item" data-testid="office-quick-travel">
                <CompassIcon class="custom size-5" aria-hidden="true" />
                <span>{$t('office.actions.quick_travel')}</span>
                {@render dockKey('M')}
              </button>
            {/snippet}
          </DropdownMenu.Trigger>
          <DropdownMenu.Content side="top" align="center" sideOffset={12} class="w-72">
            <DropdownMenu.Label>{$t('office.travel.use_label')}</DropdownMenu.Label>
            {#each OFFICE_HOTSPOTS as hotspot (hotspot.key)}
              <DropdownMenu.Item data-testid="office-use-{hotspot.key}" onclick={() => handleHotspot(hotspot)}>
                <span class="flex min-w-0 flex-1 flex-col">
                  <span class="font-medium">{$t(hotspot.labelKey)}</span>
                  <span class="ui:text-muted-foreground truncate text-xs">{$t(hotspot.hintKey)}</span>
                </span>
                {#if hotspotHasIndicator(hotspot.key, overview.indicators)}
                  <span class="size-2 rounded-full bg-[#d82676]" aria-label={$t('office.hotspots.has_update')}></span>
                {/if}
              </DropdownMenu.Item>
            {/each}
            <DropdownMenu.Separator />
            <DropdownMenu.Label>{$t('office.travel.go_label')}</DropdownMenu.Label>
            {#each OFFICE_SPOT_KEYS as spot (spot)}
              <DropdownMenu.Item data-testid="office-go-{spot}" onclick={() => stage?.travel(spot)}>
                {$t(`office.travel.spots.${spot}`)}
              </DropdownMenu.Item>
            {/each}
          </DropdownMenu.Content>
        </DropdownMenu.Root>

        <button
          type="button"
          class="office-dock-item is-primary"
          data-testid="office-open-shop"
          onclick={() => (session.isShopOpen = true)}
        >
          <StoreIcon class="custom size-5" aria-hidden="true" />
          <span>{$t('office.actions.shop')}</span>
          {@render dockKey('B')}
        </button>

        <button
          type="button"
          class="office-dock-item"
          data-testid="office-open-editor"
          onclick={() => session.openEditor()}
        >
          <PaintbrushIcon class="custom size-5" aria-hidden="true" />
          <span>{$t('office.actions.decorate')}</span>
          {#if overview.indicators.unplacedItems > 0}
            <span class="office-dock-badge">{overview.indicators.unplacedItems}</span>
          {:else}
            {@render dockKey('T')}
          {/if}
        </button>

        <button
          type="button"
          class="office-dock-item"
          data-testid="office-open-people"
          onclick={() => (isPeopleOpen = true)}
        >
          <UsersIcon class="custom size-5" aria-hidden="true" />
          <span>{$t('office.actions.people')}</span>
          {@render dockKey('P')}
        </button>

        <button
          type="button"
          class="office-dock-item"
          aria-label={$t(viewpoint === 'first' ? 'office.view.to_third_person' : 'office.view.to_first_person')}
          aria-pressed={viewpoint === 'third'}
          data-testid="office-viewpoint"
          onclick={toggleViewpoint}
        >
          {#if viewpoint === 'first'}
            <EyeIcon class="custom size-5" aria-hidden="true" />
          {:else}
            <UserIcon class="custom size-5" aria-hidden="true" />
          {/if}
          <span>{$t(`office.view.${viewpoint}_person`)}</span>
          {@render dockKey('V')}
        </button>
      </nav>

      {#if isGuideOpen && !isPaused}
        <div class="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#0f1630]/35 p-4 pb-28">
          <div class="pointer-events-auto">
            <OfficeGuide onClose={closeGuide} />
          </div>
        </div>
      {/if}
    {/if}

    {#if editor.isActive}
      <div
        class="absolute inset-x-3 bottom-3 max-h-[46%] sm:inset-x-auto sm:top-20 sm:right-4 sm:bottom-4 sm:max-h-none sm:w-80"
      >
        <OfficeEditorPanel
          {editor}
          inventory={overview.inventory}
          slotLimit={session.slotLimit}
          isSaving={officeApi.isSavingLayout}
          canDrag
          onSave={() => session.saveLayout()}
          onCancel={() => session.closeEditor()}
          onOpenShop={() => (session.isShopOpen = true)}
        />
      </div>
    {/if}

    <OfficePeople
      open={isPeopleOpen}
      colleagues={officeApi.colleagues}
      {floor}
      {floorCount}
      {floorOf}
      onOpenChange={(open) => (isPeopleOpen = open)}
      onFloorChange={(next) => (floor = next)}
      onVisit={visit}
    />
    <OfficeShop
      open={session.isShopOpen}
      coinBalance={overview.profile.coinBalance}
      onOpenChange={(open) => (session.isShopOpen = open)}
      onPurchased={() => {
        session.isShopOpen = false;
        session.openEditor();
      }}
    />
    <OfficeLevelUp
      level={overview.profile.uncelebratedLevel}
      rankKey={overview.profile.rankKey}
      onClose={() => officeApi.acknowledgeLevelUp()}
    />
  {/if}
</div>

<style>
  .office-glass {
    border: 1px solid rgb(255 255 255 / 0.12);
    background: rgb(15 22 48 / 0.72);
    color: #fff;
    box-shadow:
      0 1px 2px rgb(10 16 40 / 0.08),
      0 10px 30px rgb(10 16 40 / 0.22);
    backdrop-filter: blur(10px);
  }

  .office-icon-button {
    display: flex;
    height: 2.25rem;
    width: 2.25rem;
    align-items: center;
    justify-content: center;
    border-radius: 999px;
    color: rgb(255 255 255 / 0.85);
    transition: background-color 140ms ease;
  }

  .office-icon-button:hover,
  .office-icon-button[aria-pressed='true'] {
    background: rgb(255 255 255 / 0.14);
    color: #fff;
  }

  .office-mode-switch {
    display: flex;
    height: 2.25rem;
    align-items: center;
    gap: 0.4rem;
    border-radius: 999px;
    background: rgb(255 255 255 / 0.94);
    padding: 0 0.85rem;
    font-size: 0.8rem;
    font-weight: 600;
    white-space: nowrap;
    color: #161e38;
    transition: background-color 140ms ease;
  }

  .office-mode-switch:hover {
    background: #fff;
  }

  .office-dock-item {
    position: relative;
    display: flex;
    min-width: 4.2rem;
    flex-direction: column;
    align-items: center;
    gap: 0.25rem;
    border-radius: 1rem;
    padding: 0.55rem 0.5rem 0.45rem;
    font-size: 0.7rem;
    font-weight: 500;
    line-height: 1;
    white-space: nowrap;
    color: rgb(255 255 255 / 0.86);
    transition:
      background-color 140ms ease,
      transform 140ms ease;
  }

  .office-dock-item:hover,
  .office-dock-item[aria-expanded='true'] {
    background: rgb(255 255 255 / 0.13);
    color: #fff;
  }

  .office-dock-item:active {
    transform: scale(0.96);
  }

  .office-dock-item.is-primary {
    background: linear-gradient(140deg, #1859f1, #22a8e6);
    color: #fff;
  }

  .office-dock-item.is-primary:hover {
    filter: brightness(1.1);
  }

  .office-dock-key {
    position: absolute;
    top: 0.3rem;
    right: 0.35rem;
    font-family: inherit;
    font-size: 0.58rem;
    font-weight: 700;
    color: rgb(255 255 255 / 0.5);
  }

  .office-dock-badge {
    position: absolute;
    top: 0.2rem;
    right: 0.3rem;
    min-width: 1rem;
    border-radius: 999px;
    background: #ff4f9a;
    padding: 0.1rem 0.25rem;
    font-size: 0.6rem;
    font-weight: 700;
    color: #fff;
  }

  .office-icon-button:focus-visible,
  .office-mode-switch:focus-visible,
  .office-dock-item:focus-visible {
    outline: 2px solid #7fd8f2;
    outline-offset: 2px;
  }

  @media (pointer: coarse) {
    .office-dock-key {
      display: none;
    }
  }

  @media (max-width: 26rem) {
    .office-dock-item {
      min-width: 3.4rem;
      padding-inline: 0.2rem;
      font-size: 0.62rem;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .office-icon-button,
    .office-mode-switch,
    .office-dock-item {
      transition: none;
    }
  }
</style>
