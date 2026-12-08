<script lang="ts">
  import { untrack } from 'svelte';
  import AwardIcon from '@lucide/svelte/icons/award';
  import BookOpenIcon from '@lucide/svelte/icons/book-open';
  import GiftIcon from '@lucide/svelte/icons/gift';
  import HeadsetIcon from '@lucide/svelte/icons/headset';
  import LockIcon from '@lucide/svelte/icons/lock';
  import RouteIcon from '@lucide/svelte/icons/route';
  import { findOfficeCatalogSeedItem } from '@cio/utils/constants/office-catalog';
  import { OFFICE_SKILL_ITEM_KEYS, OFFICE_SKILL_ITEM_MIN_LEVEL } from '@cio/utils/functions/office-skill-items';
  import { Button } from '@cio/ui/base/button';
  import * as Sheet from '@cio/ui/base/sheet';
  import { Skeleton } from '@cio/ui/base/skeleton';

  import SkillIcon from '$features/skills/components/skill-icon.svelte';
  import SkillLevelBadge from '$features/skills/components/skill-level-badge.svelte';
  import { skillLevelKey, skillSourceKey } from '$features/skills/utils/skill-levels';
  import { t } from '$lib/utils/functions/translations';

  import { officeApi } from '../api/office.svelte';
  import { itemNameKey } from '../utils/office-utils';
  import type { OfficePassportSkill } from '../utils/types';
  import ItemThumb from './item-thumb.svelte';

  interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
  }

  let { open, onOpenChange }: Props = $props();

  const STATUS_CLASS: Record<string, string> = {
    PROVEN: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200',
    EXPIRING: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200',
    UNVERIFIED: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200',
    BELOW: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200',
    NONE: 'ui:bg-muted ui:text-muted-foreground'
  };
  const READINESS_CLASS: Record<string, string> = {
    READY: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200',
    UNVERIFIED: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200',
    NOT_READY: 'ui:bg-muted ui:text-muted-foreground'
  };

  const passport = $derived(officeApi.passport);
  const officeLevel = $derived(officeApi.overview?.profile.level ?? null);
  const branches = $derived.by(() => {
    const groups = new Map<string, OfficePassportSkill[]>();
    for (const skill of passport?.skills ?? []) {
      const category = skill.category.trim() || $t('office.passport.other_category');
      groups.set(category, [...(groups.get(category) ?? []), skill]);
    }

    return [...groups.entries()].map(([category, skills]) => ({ category, skills }));
  });
  const earnedItems = $derived(new Map([...(passport?.items ?? [])].reverse().map((item) => [item.key, item])));
  const newItems = $derived((passport?.items ?? []).filter((item) => passport?.newItemKeys.includes(item.key)));

  $effect(() => {
    if (open) untrack(() => void officeApi.loadPassport());
  });

  function shortDate(value: string): string {
    return new Date(value).toLocaleDateString();
  }

  function zoneOf(itemKey: string): string {
    return findOfficeCatalogSeedItem(itemKey)?.zone ?? 'desk';
  }

  function readinessPercent(proven: number, total: number): number {
    return total > 0 ? Math.round((proven / total) * 100) : 0;
  }
</script>

<Sheet.Root {open} {onOpenChange}>
  <Sheet.Content side="right" class="flex w-full flex-col gap-0 p-0 sm:max-w-xl" data-testid="office-passport">
    <Sheet.Header class="ui:border-border border-b px-5 py-4">
      <Sheet.Title class="flex items-center gap-2">
        <AwardIcon class="custom size-5 text-[var(--brand-blue)]" aria-hidden="true" />
        {$t('office.passport.title')}
      </Sheet.Title>
      <Sheet.Description>
        {passport?.jobRole
          ? $t('office.passport.description_role', { role: passport.jobRole.name })
          : $t('office.passport.description')}
      </Sheet.Description>
    </Sheet.Header>

    <div class="flex-1 space-y-6 overflow-y-auto px-5 py-4">
      {#if !passport && officeApi.passportState === 'failed'}
        <div class="flex flex-col items-center gap-3 py-10 text-center" role="alert">
          <p class="ui:text-muted-foreground text-sm">{$t('office.passport.load_failed')}</p>
          <Button size="sm" variant="outline" onclick={() => officeApi.loadPassport()}>
            {$t('office.common.retry')}
          </Button>
        </div>
      {:else if !passport}
        <div class="space-y-3" aria-busy="true">
          <Skeleton class="h-24 rounded-2xl" />
          <Skeleton class="h-40 rounded-2xl" />
          <Skeleton class="h-28 rounded-2xl" />
        </div>
      {:else}
        {#if newItems.length}
          <section class="office-passport-new" role="status" data-testid="office-passport-new-items">
            <GiftIcon class="custom size-5 flex-none" aria-hidden="true" />
            <div class="min-w-0">
              {#each newItems as item (item.key)}
                <p class="text-sm font-semibold">
                  {$t('office.passport.new_item', { item: $t(itemNameKey(item.key)), skill: item.skillName })}
                </p>
              {/each}
              <p class="text-xs opacity-80">{$t('office.passport.new_item_hint')}</p>
            </div>
          </section>
        {/if}

        <p class="ui:bg-muted ui:text-muted-foreground rounded-xl px-3 py-2 text-xs leading-5">
          {officeLevel === null
            ? $t('office.passport.separate_note')
            : $t('office.passport.separate_note_level', { level: officeLevel })}
        </p>

        {#if !passport.hasSkillProfile}
          <p class="ui:text-muted-foreground py-4 text-center text-sm" data-testid="office-passport-no-profile">
            {$t('office.passport.no_profile')}
          </p>
        {:else}
          <section>
            <h3 class="ui:text-foreground mb-2 text-sm font-semibold">{$t('office.passport.readiness_title')}</h3>
            {#if passport.roles.length}
              <ul class="space-y-2">
                {#each passport.roles as role (role.id)}
                  <li class="ui:border-border rounded-2xl border px-3 py-3" data-testid="office-passport-role">
                    <div class="flex items-center justify-between gap-2">
                      <span class="ui:text-foreground flex min-w-0 items-center gap-2 text-sm font-semibold">
                        <span class="truncate">{role.name}</span>
                        {#if role.isCurrent}
                          <span class="office-passport-tag">{$t('office.passport.current_role')}</span>
                        {/if}
                      </span>
                      {#if role.readiness}
                        <span
                          class="flex-none rounded-full px-2 py-0.5 text-[0.7rem] font-medium {READINESS_CLASS[
                            role.readiness
                          ]}"
                        >
                          {$t(`office.passport.readiness.${role.readiness.toLowerCase()}`)}
                        </span>
                      {/if}
                    </div>
                    <span class="office-passport-track" aria-hidden="true">
                      <span style="width: {readinessPercent(role.proven, role.total)}%"></span>
                    </span>
                    <div class="mt-1.5 flex items-center justify-between gap-2 text-xs">
                      <span class="ui:text-muted-foreground">
                        {$t('office.passport.proven_count', { proven: role.proven, total: role.total })}
                      </span>
                      <a
                        href="/lms/skills/roles/{role.id}"
                        class="flex items-center gap-1 font-medium text-[var(--brand-blue)]"
                      >
                        <RouteIcon class="custom size-3.5" aria-hidden="true" />
                        {$t('office.passport.open_journey')}
                      </a>
                    </div>
                  </li>
                {/each}
              </ul>
            {:else}
              <p class="ui:bg-muted ui:text-muted-foreground rounded-xl px-3 py-2 text-xs">
                {$t('office.passport.no_role')}
                <a href="/lms/skills" class="font-medium text-[var(--brand-blue)] underline-offset-2 hover:underline">
                  {$t('office.passport.choose_role')}
                </a>
              </p>
            {/if}
          </section>

          <section>
            <h3 class="ui:text-foreground mb-2 text-sm font-semibold">{$t('office.passport.tree_title')}</h3>
            {#if branches.length}
              <div class="space-y-4">
                {#each branches as branch (branch.category)}
                  <div>
                    <p class="ui:text-muted-foreground mb-1.5 text-xs font-semibold tracking-wide uppercase">
                      {branch.category}
                    </p>
                    <ul class="office-passport-branch">
                      {#each branch.skills as skill (skill.skillId)}
                        <li class="office-passport-node" data-testid="office-passport-skill" data-status={skill.status}>
                          <span class="office-passport-dot" class:is-proven={skill.isProven} aria-hidden="true"></span>
                          <div class="ui:border-border min-w-0 flex-1 rounded-2xl border px-3 py-2.5">
                            <div class="flex items-start gap-2.5">
                              <SkillIcon icon={skill.icon} badge size={16} />
                              <div class="min-w-0 flex-1">
                                <div class="flex flex-wrap items-center gap-1.5">
                                  <span class="ui:text-foreground text-sm font-semibold">{skill.name}</span>
                                  {#if skill.isCore}
                                    <span class="office-passport-tag">{$t('office.passport.core')}</span>
                                  {/if}
                                </div>
                                <div class="mt-1 flex flex-wrap items-center gap-1.5">
                                  <SkillLevelBadge level={skill.level} targetLevel={skill.targetLevel} />
                                  {#if skill.targetLevel}
                                    <span class="ui:text-muted-foreground text-xs">
                                      {$t('office.passport.target', { level: $t(skillLevelKey(skill.targetLevel)) })}
                                    </span>
                                  {/if}
                                  <span
                                    class="rounded-full px-2 py-0.5 text-[0.7rem] font-medium {STATUS_CLASS[
                                      skill.status
                                    ]}"
                                  >
                                    {$t(`office.passport.status.${skill.status.toLowerCase()}`)}
                                  </span>
                                </div>
                                {#if skill.source}
                                  <p class="ui:text-muted-foreground mt-1 text-xs">
                                    {$t(skillSourceKey(skill.source))}
                                    {#if skill.evidenceAt}
                                      · {$t('office.passport.evidence_at', { date: shortDate(skill.evidenceAt) })}
                                    {/if}
                                    {#if skill.validUntil}
                                      · {$t('office.passport.valid_until', { date: shortDate(skill.validUntil) })}
                                    {/if}
                                  </p>
                                {/if}
                                {#if skill.next}
                                  <a
                                    href={skill.next.type === 'scenario'
                                      ? `/lms/practice/${skill.next.id}`
                                      : `/lms/explore/${skill.next.id}`}
                                    class="office-passport-next"
                                  >
                                    {#if skill.next.type === 'scenario'}
                                      <HeadsetIcon class="custom size-3.5 flex-none" aria-hidden="true" />
                                    {:else}
                                      <BookOpenIcon class="custom size-3.5 flex-none" aria-hidden="true" />
                                    {/if}
                                    <span class="truncate">
                                      {$t(
                                        skill.status === 'EXPIRING'
                                          ? 'office.passport.next_refresh'
                                          : 'office.passport.next_action',
                                        { title: skill.next.title }
                                      )}
                                    </span>
                                  </a>
                                {/if}
                              </div>
                              <span
                                class="office-passport-item"
                                class:is-locked={!skill.earnedItem}
                                title={skill.earnedItem
                                  ? $t('office.passport.item_earned', { item: $t(itemNameKey(skill.itemKey)) })
                                  : $t('office.passport.item_locked', {
                                      item: $t(itemNameKey(skill.itemKey)),
                                      level: $t(skillLevelKey(OFFICE_SKILL_ITEM_MIN_LEVEL))
                                    })}
                              >
                                <ItemThumb
                                  assetKey={skill.itemKey}
                                  zone={zoneOf(skill.itemKey)}
                                  rarity="SKILL"
                                  variant="brand"
                                  class="h-full w-full"
                                />
                              </span>
                            </div>
                          </div>
                        </li>
                      {/each}
                    </ul>
                  </div>
                {/each}
              </div>
            {:else}
              <p class="ui:text-muted-foreground text-sm">{$t('office.passport.no_skills')}</p>
            {/if}
          </section>
        {/if}

        <section>
          <h3 class="ui:text-foreground mb-1 text-sm font-semibold">{$t('office.passport.items_title')}</h3>
          <p class="ui:text-muted-foreground mb-2 text-xs">
            {$t('office.passport.items_hint', { level: $t(skillLevelKey(OFFICE_SKILL_ITEM_MIN_LEVEL)) })}
          </p>
          <ul class="grid grid-cols-3 gap-2">
            {#each OFFICE_SKILL_ITEM_KEYS as key (key)}
              {@const earned = earnedItems.get(key)}
              <li
                class="ui:border-border flex flex-col items-center rounded-2xl border p-2 text-center"
                data-testid="office-passport-item-{key}"
                data-earned={Boolean(earned)}
              >
                <span class="office-passport-item is-large" class:is-locked={!earned}>
                  <ItemThumb assetKey={key} zone={zoneOf(key)} rarity="SKILL" variant="brand" class="h-full w-full" />
                  {#if !earned}
                    <LockIcon class="custom office-passport-lock size-4" aria-hidden="true" />
                  {/if}
                </span>
                <span class="ui:text-foreground mt-1.5 text-xs font-semibold">{$t(itemNameKey(key))}</span>
                <span class="ui:text-muted-foreground line-clamp-2 text-[0.7rem]">
                  {earned ? earned.skillName : $t('office.passport.item_not_yet')}
                </span>
              </li>
            {/each}
          </ul>
        </section>

        <section>
          <div class="mb-2 flex items-baseline justify-between gap-2">
            <h3 class="ui:text-foreground text-sm font-semibold">
              {$t('office.passport.certificates_title', { count: passport.certificateCount })}
            </h3>
            <a href="/lms/certificates" class="text-xs font-medium text-[var(--brand-blue)]">
              {$t('office.passport.certificates_all')}
            </a>
          </div>
          {#if passport.certificates.length}
            <ul class="space-y-1.5">
              {#each passport.certificates as certificate (certificate.courseId)}
                <li class="flex items-center gap-2 text-sm">
                  <AwardIcon class="custom size-4 flex-none text-amber-500" aria-hidden="true" />
                  <span class="ui:text-foreground min-w-0 flex-1 truncate">{certificate.title}</span>
                  <span class="ui:text-muted-foreground flex-none text-xs">{shortDate(certificate.earnedAt)}</span>
                </li>
              {/each}
            </ul>
          {:else}
            <p class="ui:text-muted-foreground text-xs">{$t('office.passport.no_certificates')}</p>
          {/if}
        </section>
      {/if}
    </div>
  </Sheet.Content>
</Sheet.Root>

<style>
  .office-passport-new {
    display: flex;
    align-items: flex-start;
    gap: 0.75rem;
    border-radius: 1rem;
    background: linear-gradient(120deg, #1859f1, #22c3e6);
    padding: 0.75rem 1rem;
    color: #fff;
  }

  .office-passport-tag {
    flex: none;
    border-radius: 999px;
    background: color-mix(in srgb, var(--brand-blue, #1859f1) 12%, transparent);
    padding: 0.05rem 0.45rem;
    font-size: 0.68rem;
    font-weight: 600;
    color: var(--brand-blue, #1859f1);
  }

  .office-passport-track {
    margin-top: 0.5rem;
    display: block;
    height: 0.35rem;
    overflow: hidden;
    border-radius: 999px;
    background: var(--muted, #e8ecf3);
  }

  .office-passport-track > span {
    display: block;
    height: 100%;
    border-radius: 999px;
    background: linear-gradient(90deg, #10b981, #22c3e6);
  }

  .office-passport-branch {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    padding-left: 1.1rem;
  }

  .office-passport-branch::before {
    position: absolute;
    top: 0.75rem;
    bottom: 0.75rem;
    left: 0.32rem;
    width: 2px;
    border-radius: 2px;
    background: var(--border, #e5e7eb);
    content: '';
  }

  .office-passport-node {
    position: relative;
    display: flex;
    align-items: flex-start;
  }

  .office-passport-dot {
    position: absolute;
    top: 1.05rem;
    left: -1.05rem;
    height: 0.7rem;
    width: 0.7rem;
    border-radius: 999px;
    border: 2px solid var(--border, #cbd5e1);
    background: var(--background, #fff);
  }

  .office-passport-dot.is-proven {
    border-color: #10b981;
    background: #10b981;
  }

  .office-passport-next {
    margin-top: 0.45rem;
    display: inline-flex;
    max-width: 100%;
    align-items: center;
    gap: 0.3rem;
    border-radius: 999px;
    border: 1px solid var(--border, #e5e7eb);
    padding: 0.2rem 0.6rem;
    font-size: 0.75rem;
    color: var(--foreground, #161e38);
  }

  .office-passport-next:hover {
    border-color: var(--brand-blue, #1859f1);
    color: var(--brand-blue, #1859f1);
  }

  .office-passport-item {
    position: relative;
    display: block;
    height: 3rem;
    width: 3rem;
    flex: none;
    overflow: hidden;
    border-radius: 0.75rem;
  }

  .office-passport-item.is-large {
    height: 4rem;
    width: 4rem;
  }

  .office-passport-item.is-locked :global(img),
  .office-passport-item.is-locked :global(svg:not(.office-passport-lock)) {
    filter: grayscale(1);
    opacity: 0.4;
  }

  .office-passport-item :global(.office-passport-lock) {
    position: absolute;
    right: 0.2rem;
    bottom: 0.2rem;
    color: var(--muted-foreground, #64748b);
  }
</style>
