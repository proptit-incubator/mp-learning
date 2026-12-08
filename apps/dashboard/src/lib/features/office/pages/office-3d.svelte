<script lang="ts">
  import { onDestroy, onMount, tick, untrack } from 'svelte';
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
  import TargetIcon from '@lucide/svelte/icons/target';
  import TrophyIcon from '@lucide/svelte/icons/trophy';
  import * as DropdownMenu from '@cio/ui/base/dropdown-menu';
  import { Spinner } from '@cio/ui/base/spinner';

  import { goto } from '$app/navigation';
  import { t } from '$lib/utils/functions/translations';
  import { currentOrg } from '$lib/utils/store/org';
  import { profile } from '$lib/utils/store/user';

  import type { OfficeGameTable, OfficeLivePosition } from '@cio/utils/functions/office-live';

  import { learningStatsApi } from '$features/learning-stats/api/learning-stats.svelte';

  import { officeApi } from '../api/office.svelte';
  import { OfficeLive } from '../api/office-live.svelte';
  import OfficeCaro from '../components/office-caro.svelte';
  import OfficeChat from '../components/office-chat.svelte';
  import OfficeEditorPanel from '../components/office-editor-panel.svelte';
  import OfficeHud from '../components/office-hud.svelte';
  import OfficeToday from '../components/office-today.svelte';
  import OfficeActivity from '../components/office-activity.svelte';
  import OfficeLeaderboardPanel from '../components/office-leaderboard.svelte';
  import OfficeLevelUp from '../components/office-level-up.svelte';
  import OfficeMinimap from '../components/office-minimap.svelte';
  import OfficePeople from '../components/office-people.svelte';
  import OfficeShop from '../components/office-shop.svelte';
  import OfficeStage from '../components/office-stage.svelte';
  import OfficeTour from '../components/office-tour.svelte';
  import {
    OFFICE_BAYS,
    OFFICE_BAYS_PER_FLOOR,
    OFFICE_SPOT_KEYS,
    bayPoint,
    isInBay,
    type OfficeSpotKey
  } from '../scene/office-plan';
  import type { OfficeHonorBoardKey, OfficeQuality, OfficeScreenRect, OfficeViewpoint } from '../scene/office-scene';
  import { OfficeLeaderboard, type OfficeLeaderboardView } from '../store/leaderboard.svelte';
  import { OfficeSession } from '../store/session.svelte';
  import {
    OFFICE_EMOTE_GLYPHS,
    OFFICE_HOTSPOTS,
    hotspotHasIndicator,
    hotspotHref,
    lookSeedOf,
    templateOf,
    type OfficeHotspot
  } from '../utils/office-utils';
  import type { OfficeColleague } from '../utils/types';
  import { activityContent, deskScreenContent, honorContent } from '../utils/learning-content';
  import { OFFICE_TOUR_FIRST_RUN_IDS, OFFICE_TOUR_STEPS, tourElement, type OfficeTourStep } from '../utils/office-tour';
  import OfficeRewardToast from '../components/office-reward-toast.svelte';
  import {
    OFFICE_2D_PATH,
    OFFICE_MONITOR_CLOSE_MESSAGE,
    isOfficeLearningLink,
    isOnOfficeTrip,
    markOfficeLanded,
    officeMonitorUrl,
    setOfficeTrip
  } from '../utils/view-mode';
  import OfficeMonitor from '../components/office-monitor.svelte';
  import OfficeDiscover from '../components/office-discover.svelte';
  import OfficePassport from '../components/office-passport.svelte';
  import OfficeReview from '../components/office-review.svelte';

  const QUALITY_STORAGE_KEY = 'mp-office-quality';
  const VIEWPOINT_STORAGE_KEY = 'mp-office-viewpoint';
  const GUIDE_STORAGE_KEY = 'mp-office-guide-seen';
  const MOUSE_LOOK_STORAGE_KEY = 'mp-office-mouse-look';
  const SLOW_DEVICE_STORAGE_KEY = 'mp-office-slow-device';
  const QUALITY_OPTIONS: OfficeQuality[] = ['low', 'medium', 'high'];
  const BUBBLE_MS = 6000;

  const session = new OfficeSession();
  const live = new OfficeLive();
  const leaderboard = new OfficeLeaderboard();
  const editor = session.editor;

  let stage = $state<OfficeStage | null>(null);
  let minimap = $state<OfficeMinimap | null>(null);
  let isFocusMode = $state(false);
  let isMouseLook = $state(true);
  let wasSlowBefore = $state(false);
  let isLite = $state(false);
  let hasReadDevice = $state(false);
  let isTourOpen = $state(false);
  let tourSteps = $state<OfficeTourStep[]>([]);
  let tourIndex = $state(0);
  let tourRect = $state<OfficeScreenRect | null>(null);
  let hasCheckedTour = false;
  let hasTourMoved = false;
  let isTravelOpen = $state(false);
  let monitorUrl = $state<string | null>(null);
  let isDiscoverOpen = $state(false);
  let isPassportOpen = $state(false);
  let isReviewOpen = $state(false);
  let isViewOptionsOpen = $state(false);
  let quality = $state<OfficeQuality>('medium');
  let viewpoint = $state<OfficeViewpoint>('first');
  let area = $state<OfficeSpotKey | null>(null);
  let isPeopleOpen = $state(false);
  let isTodayOpen = $state(false);
  let isLeaderboardOpen = $state(false);
  let leaderboardView = $state<OfficeLeaderboardView>('people');
  let isActivityOpen = $state(false);
  let floor = $state(0);
  let hasChosenFloor = false;
  let isChatOpen = $state(false);
  let openTable = $state<OfficeGameTable | null>(null);
  let now = $state(Date.now());
  let lastPosition: OfficeLivePosition | null = null;

  const overview = $derived(session.overview);
  const template = $derived(overview ? templateOf(overview.workspace.layout) : null);
  const isPaused = $derived(
    session.isShopOpen ||
      isPeopleOpen ||
      isTodayOpen ||
      isTourOpen ||
      isLeaderboardOpen ||
      isActivityOpen ||
      isTravelOpen ||
      isViewOptionsOpen ||
      monitorUrl !== null ||
      isDiscoverOpen ||
      isPassportOpen ||
      isReviewOpen ||
      isChatOpen ||
      openTable !== null ||
      overview?.profile.uncelebratedLevel != null
  );
  const colleagues = $derived(officeApi.colleagues);
  const today = $derived(officeApi.today);
  const openMissions = $derived(
    (today?.missions.filter((mission) => !mission.isDone).length ?? 0) +
      (officeApi.review && officeApi.review.items.length && !officeApi.review.isCompleted ? 1 : 0)
  );
  const honor = $derived(honorContent(leaderboard, $t));
  const activity = $derived(activityContent(learningStatsApi.activity, learningStatsApi.activityFailed, $t));
  const deskScreen = $derived(deskScreenContent(officeApi.today, $t));
  const tourStep = $derived(isTourOpen ? (tourSteps[tourIndex] ?? null) : null);
  const tourFocus = $derived(tourStep?.target.kind === 'object' ? tourStep.target.object : null);
  const me = $derived(colleagues.find((colleague) => colleague.isMe) ?? null);
  const homeFloor = $derived(me ? Math.floor(me.seat / OFFICE_BAYS_PER_FLOOR) : 0);
  const homeSeat = $derived(me && homeFloor === floor ? me.seat % OFFICE_BAYS_PER_FLOOR : null);
  const homeDesk = $derived(homeSeat === null ? null : bayPoint(OFFICE_BAYS[homeSeat], -0.2, -1.5));
  const floorCount = $derived(Math.max(1, Math.ceil(colleagues.length / OFFICE_BAYS_PER_FLOOR)));
  const seats = $derived(colleagues.slice(floor * OFFICE_BAYS_PER_FLOOR, (floor + 1) * OFFICE_BAYS_PER_FLOOR));
  const seatOf = $derived(new Map(colleagues.map((colleague) => [colleague.profileId, colleague.seat])));
  const onlineIds = $derived(new Set(Object.keys(live.players)));
  const bubbles = $derived(
    new Map(
      live.chat
        .filter((line) => now - line.at < BUBBLE_MS)
        .map((line) => [line.playerId, line.emote ? OFFICE_EMOTE_GLYPHS[line.emote] : (line.text ?? '')])
    )
  );
  const peers = $derived.by(() => {
    void live.positionsVersion;

    return Object.values(live.players).flatMap((player) => {
      if (player.id === live.selfId) return [];

      const position = live.positions.get(player.id) ?? player;
      const about = {
        id: player.id,
        lookSeed: lookSeedOf(player.id),
        name: player.name,
        says: bubbles.get(player.id) ?? null
      };
      if (position.floor !== floor) return [];

      const seat = seatOf.get(player.id);
      const bayIndex = seat === undefined ? -1 : seat % OFFICE_BAYS_PER_FLOOR;
      const isAtOwnDesk =
        position.isSeated &&
        seat !== undefined &&
        Math.floor(seat / OFFICE_BAYS_PER_FLOOR) === floor &&
        isInBay(OFFICE_BAYS[bayIndex], position.x, position.z);

      return [
        { ...about, x: position.x, z: position.z, heading: position.heading, seat: isAtOwnDesk ? bayIndex : null }
      ];
    });
  });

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
    isMouseLook = readStored(MOUSE_LOOK_STORAGE_KEY, ['on', 'off'] as const) !== 'off';
    wasSlowBefore = readStored(SLOW_DEVICE_STORAGE_KEY, ['1'] as const) !== null;
    hasReadDevice = true;
    if (window.self !== window.top) {
      window.parent.postMessage({ type: OFFICE_MONITOR_CLOSE_MESSAGE }, window.location.origin);

      return;
    }

    markOfficeLanded();
    if (isOnOfficeTrip()) session.watchForRewards();
    setOfficeTrip(false);
  });

  $effect(() => {
    session.load($currentOrg.id);
  });

  $effect(() => {
    leaderboard.loadWeekly($currentOrg.id);
  });

  $effect(() => {
    const organizationId = $currentOrg.id;
    const profileId = $profile.id;
    const isCelebrating = overview?.profile.uncelebratedLevel != null;
    if (hasCheckedTour || !stage || !me || !organizationId || !profileId || !hasReadDevice || isCelebrating) return;

    hasCheckedTour = true;
    const hasSeenTour =
      readStored(GUIDE_STORAGE_KEY, ['1'] as const) !== null || readStored(tourSeenKey(), ['1'] as const) !== null;
    if (!hasSeenTour) void tick().then(() => untrack(() => startTour(false)));
  });

  $effect(() => {
    if ($currentOrg.id) untrack(() => void learningStatsApi.loadActivity());
  });

  $effect(() => {
    session.syncDraft();
  });

  $effect(() => {
    const organizationId = $currentOrg.id;
    if (officeApi.loadState === 'ready') untrack(() => live.connect(organizationId));
  });

  $effect(() => {
    if (!me || hasChosenFloor) return;

    hasChosenFloor = true;
    floor = homeFloor;
  });

  $effect(() => {
    if (live.status === 'online' && lastPosition) live.sendPosition(lastPosition);
  });

  $effect(() => {
    const timer = setInterval(() => (now = Date.now()), 1000);

    return () => clearInterval(timer);
  });

  onDestroy(() => {
    live.disconnect();
    session.stopWatchingForRewards();
  });

  /** Tells the others where this person stands, in the coordinates everyone shares. */
  function reportPose(x: number, z: number, heading: number, isSeated: boolean) {
    minimap?.setPose(x, z, heading);
    lastPosition = { floor, x, z, heading, isSeated };
    live.sendPosition(lastPosition);
  }

  function nameOf(playerId: string): string {
    return (
      live.players[playerId]?.name ?? colleagues.find((colleague) => colleague.profileId === playerId)?.fullname ?? ''
    );
  }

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

  function tourSeenKey(): string {
    return `mp-office-tour-seen:${$currentOrg.id}:${$profile.id}`;
  }

  function isTourStepAvailable(step: OfficeTourStep): boolean {
    if (step.target.kind === 'element') return tourElement(step.target.selector) !== null;
    if (step.target.kind === 'object' && step.target.object !== 'leaderboard') return me !== null;

    return true;
  }

  /** Starts the guided tour: a short one the first time, every step when asked for from the help button. */
  function startTour(isFull = true) {
    tourSteps = OFFICE_TOUR_STEPS.filter(
      (step) => (isFull || OFFICE_TOUR_FIRST_RUN_IDS.includes(step.id)) && isTourStepAvailable(step)
    );
    tourIndex = 0;
    tourRect = null;
    hasTourMoved = false;
    isTourOpen = true;
  }

  /** Moves the tour to a step, first standing the person in front of the step's object when it has one. */
  async function showTourStep(index: number) {
    const step = tourSteps[index];
    tourRect = null;
    tourIndex = index;
    if (step?.target.kind !== 'object') return;

    const object = step.target.object;
    if (object !== 'leaderboard' && object !== 'departments' && floor !== homeFloor) {
      floor = homeFloor;
      await tick();
    }

    hasTourMoved = true;
    stage?.showObject(object);
  }

  function closeTour() {
    isTourOpen = false;
    tourRect = null;
    store(GUIDE_STORAGE_KEY, '1');
    store(tourSeenKey(), '1');
    if (hasTourMoved) void travel('myDesk');
  }

  /**
   * Shows a learning page on the desk monitor, so learning happens inside the office instead of sending the person
   * away to the LMS. Any panel open over the office closes first.
   */
  function openOnMonitor(href: string) {
    isTodayOpen = false;
    isDiscoverOpen = false;
    isPassportOpen = false;
    isLeaderboardOpen = false;
    isActivityOpen = false;
    isPeopleOpen = false;
    isTravelOpen = false;
    session.isShopOpen = false;
    monitorUrl = officeMonitorUrl(href);
  }

  /** Turns the monitor off and picks up whatever the learning on it earned. */
  function closeMonitor() {
    monitorUrl = null;
    void officeApi.loadToday();
    session.watchForRewards();
  }

  /** Learning links anywhere in the office (missions, Buddy, leaderboards) open on the monitor. */
  function openLearningLinksOnMonitor(event: MouseEvent) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }

    const link = (event.target as Element | null)?.closest?.('a[href]');
    if (!(link instanceof HTMLAnchorElement) || link.target === '_blank') return;
    if (!isOfficeLearningLink(link.href)) return;

    event.preventDefault();
    openOnMonitor(link.href);
  }

  $effect(() => {
    document.addEventListener('click', openLearningLinksOnMonitor, true);

    return () => document.removeEventListener('click', openLearningLinksOnMonitor, true);
  });

  function handleHotspot(hotspot: OfficeHotspot) {
    const href = hotspotHref(hotspot, today?.missions ?? null);
    if (href) {
      openOnMonitor(href);

      return;
    }

    if (hotspot.key === 'buddy') isTodayOpen = true;
    else if (hotspot.key === 'bookshelf') isDiscoverOpen = true;
    else if (hotspot.key === 'trophyShelf') isPassportOpen = true;
    else if (hotspot.key === 'activity') isActivityOpen = true;
    else session.openEditor();
  }

  function openLeaderboard(board: OfficeHonorBoardKey) {
    leaderboardView = board === 'departments' ? 'departments' : 'people';
    isLeaderboardOpen = true;
  }

  /** Takes the person to the honour corner, unless they stand in it already, and opens the leaderboard there. */
  async function visitHonorCorner() {
    if (area !== 'honorCorner') await travel('honorCorner');
    openLeaderboard('leaderboard');
  }

  /** Goes to an area; "my desk" first brings back the floor the person's own bay is on. */
  async function travel(spot: OfficeSpotKey) {
    if (spot === 'myDesk' && floor !== homeFloor) {
      floor = homeFloor;
      await tick();
    }

    stage?.travel(spot);
  }

  /** Opens the desk editor, which only works on the floor the person's own bay is on. */
  async function decorate() {
    if (floor !== homeFloor) {
      floor = homeFloor;
      await tick();
    }

    session.openEditor();
  }

  function floorOf(colleague: OfficeColleague): number | null {
    return Math.floor(colleague.seat / OFFICE_BAYS_PER_FLOOR);
  }

  /** Goes to a colleague's bay, switching to the floor it is on first. */
  async function visit(colleague: OfficeColleague) {
    isPeopleOpen = false;
    floor = Math.floor(colleague.seat / OFFICE_BAYS_PER_FLOOR);
    await tick();
    stage?.visitSeat(colleague.seat % OFFICE_BAYS_PER_FLOOR);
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
    KeyH: () => void travel('myDesk'),
    KeyM: () => (isTravelOpen = !isTravelOpen),
    KeyB: () => (session.isShopOpen = true),
    KeyT: () => void decorate(),
    KeyP: () => (isPeopleOpen = true),
    KeyJ: () => (isTodayOpen = true),
    KeyL: () => void visitHonorCorner(),
    KeyV: toggleViewpoint
  };

  function handleShortcut(event: KeyboardEvent) {
    const target = event.target;
    const isTyping =
      target instanceof HTMLElement &&
      (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
    if (isTyping || isPaused || editor.isActive || event.ctrlKey || event.metaKey || event.altKey) return;

    if (event.key === 'Enter' && !(target instanceof HTMLElement && ['BUTTON', 'A'].includes(target.tagName))) {
      event.preventDefault();
      isChatOpen = true;

      return;
    }

    if (event.key === '?') {
      startTour(true);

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

<div
  class="fixed inset-0 overflow-hidden bg-[#dcecf8]"
  class:office-lite={isLite}
  data-testid="office-page"
  data-mode="office"
>
  {#if !overview || !template || !hasReadDevice}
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
      {homeSeat}
      {seats}
      {peers}
      {onlineIds}
      games={live.games}
      {nameOf}
      indicators={overview.indicators}
      {quality}
      {wasSlowBefore}
      onLite={() => (isLite = true)}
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
      {honor}
      {activity}
      {deskScreen}
      onLeaderboard={openLeaderboard}
      onGame={(table) => (openTable = table)}
      onPose={reportPose}
      onAreaChange={(next) => (area = next)}
      onSlowFrames={() => {
        quality = 'low';
        store(SLOW_DEVICE_STORAGE_KEY, '1');
      }}
      onUnavailable={handleUnavailable}
      {tourFocus}
      onTourRect={(rect) => (tourRect = rect ? { ...rect } : null)}
    />

    <header
      class="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-start justify-between gap-2 p-3 sm:p-4"
    >
      <div class="pointer-events-auto transition-opacity {isFocusMode ? 'opacity-50' : ''}">
        <OfficeHud
          profile={overview.profile}
          fullname={$profile.fullname ?? ''}
          tone="glass"
          streakDays={today?.streak.current ?? null}
          onStreak={() => (isTodayOpen = true)}
        />
      </div>

      <div class="office-glass pointer-events-auto ml-auto flex items-center gap-1 rounded-full p-1">
        <button
          type="button"
          class="office-icon-button is-compact-only"
          aria-label={$t('office.leaderboard.open')}
          title={$t('office.leaderboard.open')}
          data-testid="office-open-leaderboard-compact"
          data-tour="leaderboard"
          onclick={visitHonorCorner}
        >
          <TrophyIcon class="custom size-4.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          class="office-icon-button"
          aria-label={$t('office.actions.help')}
          aria-pressed={isTourOpen}
          title={$t('office.actions.help')}
          data-testid="office-help"
          data-tour="help"
          onclick={() => startTour(true)}
        >
          <CircleQuestionMarkIcon class="custom size-4.5" aria-hidden="true" />
        </button>

        <DropdownMenu.Root bind:open={isViewOptionsOpen}>
          <DropdownMenu.Trigger>
            {#snippet child({ props })}
              <button
                {...props}
                type="button"
                class="office-icon-button"
                aria-label={$t('office.actions.view_options')}
                title={$t('office.actions.view_options')}
                data-testid="office-view-options"
                data-tour="settings"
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

        <button
          type="button"
          class="office-mode-switch"
          data-testid="office-switch-classic"
          data-tour="classic"
          onclick={switchToClassic}
        >
          <LayoutDashboardIcon class="custom size-4" aria-hidden="true" />
          {$t('office.view.switch_to_classic')}
        </button>
      </div>
    </header>

    {#if !editor.isActive}
      <div
        class="pointer-events-none absolute bottom-24 left-3 flex flex-col items-start gap-2 md:bottom-4 md:left-4 {isFocusMode
          ? 'opacity-50'
          : ''}"
      >
        <div class="pointer-events-auto" data-tour="chat">
          <OfficeChat
            lines={live.chat}
            status={live.status}
            selfId={live.selfId}
            onlineCount={live.onlineCount}
            isOpen={isChatOpen}
            onOpenChange={(next) => (isChatOpen = next)}
            onSend={(text) => live.sendChat(text)}
            onEmote={(emote) => live.sendEmote(emote)}
          />
        </div>
        <div class="pointer-events-auto hidden md:block" data-tour="minimap">
          <OfficeMinimap bind:this={minimap} {area} {homeDesk} onTravel={travel} />
        </div>
      </div>

      {#if openTable && live.games[openTable]}
        {@const table = openTable}
        <div class="pointer-events-none absolute inset-0 flex items-center justify-center p-4 pb-24">
          <div class="pointer-events-auto">
            <OfficeCaro
              game={live.games[table]}
              selfId={live.selfId}
              {nameOf}
              onSit={() => live.sitAt(table)}
              onLeave={() => live.leaveTable(table)}
              onRematch={() => live.rematch(table)}
              onPlay={(cell) => live.play(table, cell)}
              onClose={() => (openTable = null)}
            />
          </div>
        </div>
      {/if}

      <nav
        class="office-dock office-glass absolute bottom-3 left-1/2 flex -translate-x-1/2 items-stretch gap-0.5 rounded-[1.4rem] p-1.5 sm:bottom-4"
        aria-label={$t('office.dock.label')}
        data-testid="office-dock"
      >
        <button
          type="button"
          class="office-dock-item"
          data-testid="office-go-home"
          data-tour="my_desk"
          onclick={() => travel('myDesk')}
        >
          <HouseIcon class="custom size-5" aria-hidden="true" />
          <span>{$t('office.actions.my_desk')}</span>
          {@render dockKey('H')}
        </button>

        <button
          type="button"
          class="office-dock-item"
          data-testid="office-open-today"
          data-tour="today"
          onclick={() => (isTodayOpen = true)}
        >
          <TargetIcon class="custom size-5" aria-hidden="true" />
          <span>{$t('office.actions.today')}</span>
          {#if openMissions > 0}
            <span class="office-dock-badge">{openMissions}</span>
          {:else}
            {@render dockKey('J')}
          {/if}
        </button>

        <button
          type="button"
          class="office-dock-item is-roomy-only"
          data-testid="office-open-leaderboard"
          data-tour="leaderboard"
          onclick={visitHonorCorner}
        >
          <TrophyIcon class="custom size-5" aria-hidden="true" />
          <span>{$t('office.leaderboard.open')}</span>
          {@render dockKey('L')}
        </button>

        <DropdownMenu.Root bind:open={isTravelOpen}>
          <DropdownMenu.Trigger>
            {#snippet child({ props })}
              <button
                {...props}
                type="button"
                class="office-dock-item"
                data-testid="office-quick-travel"
                data-tour="travel"
              >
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
              <DropdownMenu.Item data-testid="office-go-{spot}" onclick={() => travel(spot)}>
                {$t(`office.travel.spots.${spot}`)}
              </DropdownMenu.Item>
            {/each}
          </DropdownMenu.Content>
        </DropdownMenu.Root>

        <button
          type="button"
          class="office-dock-item is-primary"
          data-testid="office-open-shop"
          data-tour="shop"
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
          data-tour="decorate"
          onclick={decorate}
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
          data-tour="people"
          onclick={() => (isPeopleOpen = true)}
        >
          <UsersIcon class="custom size-5" aria-hidden="true" />
          <span>{$t('office.actions.people')}</span>
          {#if officeApi.feed?.unseenKudos}
            <span class="office-dock-badge" data-testid="office-kudos-badge">{officeApi.feed.unseenKudos}</span>
          {/if}
          {@render dockKey('P')}
        </button>

        <button
          type="button"
          class="office-dock-item"
          aria-label={$t(viewpoint === 'first' ? 'office.view.to_third_person' : 'office.view.to_first_person')}
          aria-pressed={viewpoint === 'third'}
          data-testid="office-viewpoint"
          data-tour="viewpoint"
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

    <OfficeToday
      open={isTodayOpen}
      {today}
      review={officeApi.review}
      onReview={() => {
        isTodayOpen = false;
        isReviewOpen = true;
      }}
      onOpenChange={(open) => (isTodayOpen = open)}
      onStart={() => setOfficeTrip(true)}
    />
    <OfficeLeaderboardPanel
      open={isLeaderboardOpen}
      {leaderboard}
      view={leaderboardView}
      onOpenChange={(open) => (isLeaderboardOpen = open)}
      onViewChange={(view) => (leaderboardView = view)}
      onLeave={() => setOfficeTrip(true)}
    />
    <OfficeActivity
      open={isActivityOpen}
      onOpenChange={(open) => (isActivityOpen = open)}
      onLeave={() => setOfficeTrip(true)}
    />
    <OfficePeople
      open={isPeopleOpen}
      {colleagues}
      {floor}
      {floorCount}
      {floorOf}
      {onlineIds}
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
        void decorate();
      }}
    />
    <OfficeReview
      open={isReviewOpen}
      onOpenChange={(open) => (isReviewOpen = open)}
      onFinished={() => session.watchForRewards()}
    />
    <OfficeDiscover open={isDiscoverOpen} onOpenChange={(open) => (isDiscoverOpen = open)} />
    <OfficePassport open={isPassportOpen} onOpenChange={(open) => (isPassportOpen = open)} />
    <OfficeMonitor url={monitorUrl} onClose={closeMonitor} />
    {#if $profile.id}
      <OfficeRewardToast
        profile={overview.profile}
        missionsDone={today ? today.missions.filter((mission) => mission.isDone).length : null}
        businessDay={today?.businessDay ?? null}
        storageKey="mp-office-seen:{$currentOrg.id}:{$profile.id}"
      />
    {/if}
    <OfficeLevelUp
      level={overview.profile.uncelebratedLevel}
      rankKey={overview.profile.rankKey}
      onClose={() => officeApi.acknowledgeLevelUp()}
    />

    {#if isTourOpen}
      <OfficeTour
        steps={tourSteps}
        index={tourIndex}
        objectRect={tourRect}
        onIndexChange={(index) => void showTourStep(index)}
        onClose={closeTour}
      />
    {/if}
  {/if}
</div>

<style>
  .office-lite :global(*) {
    backdrop-filter: none !important;
  }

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

  .office-icon-button.is-compact-only {
    display: none;
  }

  @media (max-width: 40rem) {
    .office-icon-button.is-compact-only {
      display: flex;
    }

    .office-dock-item.is-roomy-only {
      display: none;
    }

    .office-dock {
      left: 0.5rem;
      right: 0.5rem;
      translate: none;
      transform: none;
    }

    .office-dock-item {
      flex: 1 1 0;
      min-width: 0;
      padding-inline: 0.15rem;
      font-size: 0.62rem;
      line-height: 1.15;
      white-space: normal;
      text-align: center;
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
