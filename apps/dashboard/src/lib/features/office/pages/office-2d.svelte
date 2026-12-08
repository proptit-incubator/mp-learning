<script lang="ts">
  import BoxIcon from '@lucide/svelte/icons/box';
  import PaintbrushIcon from '@lucide/svelte/icons/paintbrush';
  import StoreIcon from '@lucide/svelte/icons/store';
  import TargetIcon from '@lucide/svelte/icons/target';
  import TrophyIcon from '@lucide/svelte/icons/trophy';
  import { Button } from '@cio/ui/base/button';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Empty } from '@cio/ui/custom/empty';

  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { t } from '$lib/utils/functions/translations';
  import { currentOrg } from '$lib/utils/store/org';
  import { profile } from '$lib/utils/store/user';

  import { officeApi } from '../api/office.svelte';
  import OfficeClassic from '../components/office-classic.svelte';
  import OfficeEditorPanel from '../components/office-editor-panel.svelte';
  import OfficeHud from '../components/office-hud.svelte';
  import OfficeLeaderboardPanel from '../components/office-leaderboard.svelte';
  import OfficeLeaderboardCard from '../components/office-leaderboard-card.svelte';
  import OfficeLevelUp from '../components/office-level-up.svelte';
  import OfficeShop from '../components/office-shop.svelte';
  import OfficeToday from '../components/office-today.svelte';
  import { OfficeLeaderboard, type OfficeLeaderboardView } from '../store/leaderboard.svelte';
  import { OfficeSession } from '../store/session.svelte';
  import { hotspotHref, templateOf, type OfficeHotspot } from '../utils/office-utils';
  import OfficeRewardToast from '../components/office-reward-toast.svelte';
  import OfficeDiscover from '../components/office-discover.svelte';
  import OfficePassport from '../components/office-passport.svelte';
  import OfficePeople from '../components/office-people.svelte';
  import UsersIcon from '@lucide/svelte/icons/users';
  import OfficeReview from '../components/office-review.svelte';
  import { OFFICE_3D_PATH } from '../utils/view-mode';

  const session = new OfficeSession();
  const leaderboard = new OfficeLeaderboard();
  const editor = session.editor;

  let isTodayOpen = $state(false);
  let isDiscoverOpen = $state(false);
  let isPassportOpen = $state(false);
  let isPeopleOpen = $state(false);
  let isReviewOpen = $state(false);
  let isLeaderboardOpen = $state(false);
  let leaderboardView = $state<OfficeLeaderboardView>('people');

  const overview = $derived(session.overview);
  const today = $derived(officeApi.today);
  const template = $derived(overview ? templateOf(overview.workspace.layout) : null);
  const is3dUnavailable = $derived(page.url.searchParams.has('unavailable'));

  $effect(() => {
    session.load($currentOrg.id);
  });

  $effect(() => {
    leaderboard.loadWeekly($currentOrg.id);
  });

  $effect(() => {
    session.syncDraft();
  });

  function handleHotspot(hotspot: OfficeHotspot) {
    const href = hotspotHref(hotspot, officeApi.today?.missions ?? null);
    if (href) {
      void goto(href);

      return;
    }

    if (hotspot.key === 'buddy') isTodayOpen = true;
    else if (hotspot.key === 'bookshelf') isDiscoverOpen = true;
    else if (hotspot.key === 'trophyShelf') isPassportOpen = true;
    else session.openEditor();
  }

  async function enterOffice() {
    await session.chooseViewMode('office');
    void goto(OFFICE_3D_PATH);
  }
</script>

{#if officeApi.loadState === 'loading'}
  <div class="space-y-4 py-4" aria-busy="true">
    <Skeleton class="h-16 w-80 rounded-2xl" />
    <Skeleton class="h-96 w-full rounded-2xl" />
  </div>
{:else if officeApi.loadState === 'disabled'}
  <div class="py-10">
    <Empty title={$t('office.disabled.title')} description={$t('office.disabled.description')} icon={BoxIcon}>
      <Button variant="outline" href="/lms">{$t('office.disabled.action')}</Button>
    </Empty>
  </div>
{:else if officeApi.loadState === 'failed' || !overview || !template}
  <div class="py-10">
    <div class="ui:bg-danger-soft ui:text-danger-foreground mx-auto max-w-md rounded-2xl p-5 text-center" role="alert">
      <p class="font-semibold">{$t('office.errors.load_title')}</p>
      <p class="mt-1 text-sm">{$t('office.errors.load_description')}</p>
      <Button class="mt-3" size="sm" variant="outline" onclick={() => officeApi.loadOverview()}>
        {$t('office.common.retry')}
      </Button>
    </div>
  </div>
{:else}
  <div class="space-y-4 py-4" data-testid="office-page" data-mode="classic">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <OfficeHud profile={overview.profile} fullname={$profile.fullname ?? ''} />
      <div class="flex flex-wrap items-center justify-end gap-2">
        <Button size="sm" variant="outline" testId="office-open-today" onclick={() => (isTodayOpen = true)}>
          <TargetIcon class="size-4" />
          {$t('office.actions.today')}
        </Button>
        <Button size="sm" variant="outline" testId="office-open-people" onclick={() => (isPeopleOpen = true)}>
          <UsersIcon class="size-4" />
          {$t('office.actions.people')}
          {#if officeApi.feed?.unseenKudos}
            <span class="rounded-full bg-[#d82676] px-1.5 text-[0.68rem] leading-4 font-bold text-white">
              {officeApi.feed.unseenKudos}
            </span>
          {/if}
        </Button>
        <Button size="sm" variant="outline" testId="office-open-shop" onclick={() => (session.isShopOpen = true)}>
          <StoreIcon class="size-4" />
          {$t('office.actions.shop')}
        </Button>
        <Button size="sm" variant="outline" testId="office-open-leaderboard" onclick={() => (isLeaderboardOpen = true)}>
          <TrophyIcon class="size-4" />
          {$t('office.leaderboard.open')}
        </Button>
        {#if !editor.isActive}
          <Button size="sm" variant="outline" testId="office-open-editor" onclick={() => session.openEditor()}>
            <PaintbrushIcon class="size-4" />
            {$t('office.actions.decorate')}
            {#if overview.indicators.unplacedItems > 0}
              <span class="rounded-full bg-[#d82676] px-1.5 text-[0.68rem] leading-4 font-bold text-white">
                {overview.indicators.unplacedItems}
              </span>
            {/if}
          </Button>
        {/if}
        <Button size="sm" testId="office-enter-3d" onclick={enterOffice}>
          <BoxIcon class="size-4" />
          {$t('office.view.enter_office')}
        </Button>
      </div>
    </div>

    {#if is3dUnavailable}
      <p class="ui:bg-info-soft ui:text-info-foreground rounded-xl px-3 py-2 text-sm" role="status">
        {$t('office.view.unavailable')}
      </p>
    {/if}

    <div class="grid gap-4 {editor.isActive ? 'xl:grid-cols-[minmax(0,1fr)_20rem]' : ''}">
      <OfficeClassic
        {template}
        placements={session.placements}
        inventory={overview.inventory}
        indicators={overview.indicators}
        isEditing={editor.isActive}
        selectedId={editor.selectedId}
        onSelect={(inventoryId) => (editor.selectedId = inventoryId)}
        onHotspot={handleHotspot}
      >
        {#snippet areasFooter()}
          <OfficeLeaderboardCard {leaderboard} onOpen={() => (isLeaderboardOpen = true)} />
        {/snippet}
      </OfficeClassic>
      {#if editor.isActive}
        <div class="xl:sticky xl:top-4 xl:max-h-[calc(100dvh-6rem)] xl:self-start">
          <OfficeEditorPanel
            {editor}
            inventory={overview.inventory}
            slotLimit={session.slotLimit}
            isSaving={officeApi.isSavingLayout}
            canDrag={false}
            onSave={() => session.saveLayout()}
            onCancel={() => session.closeEditor()}
            onOpenShop={() => (session.isShopOpen = true)}
          />
        </div>
      {/if}
    </div>
  </div>

  <OfficeToday
    open={isTodayOpen}
    {today}
    review={officeApi.review}
    onReview={() => {
      isTodayOpen = false;
      isReviewOpen = true;
    }}
    onOpenChange={(open) => (isTodayOpen = open)}
    onStart={() => {}}
    showStreak={false}
  />
  <OfficeLeaderboardPanel
    open={isLeaderboardOpen}
    {leaderboard}
    view={leaderboardView}
    onOpenChange={(open) => (isLeaderboardOpen = open)}
    onViewChange={(view) => (leaderboardView = view)}
    showStreak={false}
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
  <OfficeReview
    open={isReviewOpen}
    onOpenChange={(open) => (isReviewOpen = open)}
    onFinished={() => session.watchForRewards()}
  />
  <OfficePeople
    open={isPeopleOpen}
    colleagues={officeApi.colleagues}
    floor={0}
    floorCount={1}
    floorOf={() => null}
    onlineIds={new Set()}
    onOpenChange={(open) => (isPeopleOpen = open)}
    onFloorChange={() => undefined}
  />
  <OfficeDiscover open={isDiscoverOpen} onOpenChange={(open) => (isDiscoverOpen = open)} />
  <OfficePassport open={isPassportOpen} onOpenChange={(open) => (isPassportOpen = open)} />
  {#if $profile.id}
    <OfficeRewardToast
      profile={overview.profile}
      missionsDone={officeApi.today ? officeApi.today.missions.filter((mission) => mission.isDone).length : null}
      businessDay={officeApi.today?.businessDay ?? null}
      storageKey="mp-office-seen:{$currentOrg.id}:{$profile.id}"
    />
  {/if}
  <OfficeLevelUp
    level={overview.profile.uncelebratedLevel}
    rankKey={overview.profile.rankKey}
    onClose={() => officeApi.acknowledgeLevelUp()}
  />
{/if}
