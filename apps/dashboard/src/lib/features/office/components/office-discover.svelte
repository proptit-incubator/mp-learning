<script lang="ts">
  import { untrack } from 'svelte';
  import BookOpenIcon from '@lucide/svelte/icons/book-open';
  import HeadsetIcon from '@lucide/svelte/icons/headset';
  import PlayIcon from '@lucide/svelte/icons/play';
  import SparklesIcon from '@lucide/svelte/icons/sparkles';
  import TargetIcon from '@lucide/svelte/icons/target';
  import { Button } from '@cio/ui/base/button';
  import * as Sheet from '@cio/ui/base/sheet';
  import { Skeleton } from '@cio/ui/base/skeleton';

  import { t } from '$lib/utils/functions/translations';

  import { officeApi } from '../api/office.svelte';

  interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
  }

  let { open, onOpenChange }: Props = $props();

  const discover = $derived(officeApi.discover);
  const isEmpty = $derived(
    Boolean(discover) && !discover!.continueCourses.length && !discover!.skills.length && !discover!.library.length
  );

  $effect(() => {
    if (open) untrack(() => void officeApi.loadDiscover());
  });

  function levelPercent(level: number | null, target: number): number {
    return Math.min(100, Math.round(((level ?? 0) / Math.max(1, target)) * 100));
  }
</script>

<Sheet.Root {open} {onOpenChange}>
  <Sheet.Content side="right" class="flex w-full flex-col gap-0 p-0 sm:max-w-lg" data-testid="office-discover">
    <Sheet.Header class="ui:border-border border-b px-5 py-4">
      <Sheet.Title class="flex items-center gap-2">
        <SparklesIcon class="custom size-5 text-[var(--brand-blue)]" aria-hidden="true" />
        {$t('office.discover.title')}
      </Sheet.Title>
      <Sheet.Description>
        {discover?.jobRole
          ? $t('office.discover.description_role', { role: discover.jobRole.name })
          : $t('office.discover.description')}
      </Sheet.Description>
    </Sheet.Header>

    <div class="flex-1 space-y-6 overflow-y-auto px-5 py-4">
      {#if !discover && officeApi.discoverState === 'failed'}
        <div class="flex flex-col items-center gap-3 py-10 text-center" role="alert">
          <p class="ui:text-muted-foreground text-sm">{$t('office.discover.load_failed')}</p>
          <Button size="sm" variant="outline" onclick={() => officeApi.loadDiscover()}>
            {$t('office.common.retry')}
          </Button>
        </div>
      {:else if !discover}
        <div class="space-y-3" aria-busy="true">
          <Skeleton class="h-20 rounded-2xl" />
          <Skeleton class="h-20 rounded-2xl" />
          <Skeleton class="h-32 rounded-2xl" />
        </div>
      {:else if isEmpty}
        <p class="ui:text-muted-foreground py-10 text-center text-sm">{$t('office.discover.empty')}</p>
      {:else}
        {#if discover.continueCourses.length}
          <section>
            <h3 class="ui:text-foreground mb-2 text-sm font-semibold">{$t('office.discover.continue_title')}</h3>
            <ul class="space-y-2">
              {#each discover.continueCourses as course (course.id)}
                <li>
                  <a
                    href="/courses/{course.id}/lessons?next=true"
                    class="office-discover-row"
                    data-testid="office-discover-continue"
                  >
                    <span class="office-discover-thumb">
                      {#if course.bannerImage}
                        <img src={course.bannerImage} alt="" loading="lazy" />
                      {:else}
                        <BookOpenIcon class="custom size-5" aria-hidden="true" />
                      {/if}
                    </span>
                    <span class="min-w-0 flex-1">
                      <span class="ui:text-foreground block truncate text-sm font-semibold">{course.title}</span>
                      <span class="ui:text-muted-foreground block text-xs">
                        {course.isAssigned ? $t('office.discover.assigned') : $t('office.discover.self_paced')}
                        {#if course.dueDate}
                          · {$t('office.discover.due', { date: new Date(course.dueDate).toLocaleDateString() })}
                        {/if}
                      </span>
                      <span class="office-discover-track" aria-hidden="true">
                        <span style="width: {course.progress}%"></span>
                      </span>
                    </span>
                    <span class="office-discover-cta">
                      <PlayIcon class="custom size-3.5" aria-hidden="true" />
                      {course.isStarted ? $t('office.discover.resume') : $t('office.discover.start')}
                    </span>
                  </a>
                </li>
              {/each}
            </ul>
          </section>
        {/if}

        {#if discover.skills.length}
          <section>
            <h3 class="ui:text-foreground mb-2 text-sm font-semibold">{$t('office.discover.skills_title')}</h3>
            <ul class="space-y-2">
              {#each discover.skills as skill (skill.skillId)}
                <li class="ui:border-border rounded-2xl border px-3 py-3" data-testid="office-discover-skill">
                  <div class="flex items-center justify-between gap-2">
                    <span class="ui:text-foreground flex min-w-0 items-center gap-2 text-sm font-semibold">
                      <TargetIcon class="custom size-4 flex-none text-[var(--brand-blue)]" aria-hidden="true" />
                      <span class="truncate">{skill.name}</span>
                    </span>
                    <span class="ui:text-muted-foreground flex-none text-xs tabular-nums">
                      {$t('office.discover.level', { level: skill.level ?? 0, target: skill.targetLevel })}
                    </span>
                  </div>
                  <span class="office-discover-track is-skill" class:is-met={skill.gap === 0} aria-hidden="true">
                    <span style="width: {levelPercent(skill.level, skill.targetLevel)}%"></span>
                  </span>
                  {#if skill.gap === 0}
                    <p class="mt-1.5 text-xs text-emerald-700 dark:text-emerald-300">
                      {$t('office.discover.skill_met')}
                    </p>
                  {:else if skill.courses.length || skill.scenarios.length}
                    <div class="mt-2 flex flex-wrap gap-1.5">
                      {#each skill.scenarios as scenario (scenario.id)}
                        <a href="/lms/practice/{scenario.id}" class="office-discover-chip">
                          <HeadsetIcon class="custom size-3.5" aria-hidden="true" />
                          {scenario.title}
                        </a>
                      {/each}
                      {#each skill.courses as course (course.id)}
                        <a href="/lms/explore/{course.id}" class="office-discover-chip">
                          <BookOpenIcon class="custom size-3.5" aria-hidden="true" />
                          {course.title}
                        </a>
                      {/each}
                    </div>
                  {:else}
                    <p class="ui:text-muted-foreground mt-1.5 text-xs">{$t('office.discover.skill_no_picks')}</p>
                  {/if}
                </li>
              {/each}
            </ul>
          </section>
        {:else if !discover.jobRole}
          <p class="ui:bg-muted ui:text-muted-foreground rounded-xl px-3 py-2 text-xs">
            {$t('office.discover.no_role')}
            <a href="/lms/skills" class="font-medium text-[var(--brand-blue)] underline-offset-2 hover:underline">
              {$t('office.discover.choose_role')}
            </a>
          </p>
        {/if}

        {#if discover.library.length}
          <section>
            <div class="mb-2 flex items-baseline justify-between gap-2">
              <h3 class="ui:text-foreground text-sm font-semibold">{$t('office.discover.library_title')}</h3>
              <a href="/lms/explore" class="text-xs font-medium text-[var(--brand-blue)]">
                {$t('office.discover.library_all')}
              </a>
            </div>
            <ul class="grid grid-cols-2 gap-2">
              {#each discover.library as course (course.id)}
                <li>
                  <a href="/lms/explore/{course.id}" class="office-discover-card" data-testid="office-discover-library">
                    <span class="office-discover-cover">
                      {#if course.bannerImage}
                        <img src={course.bannerImage} alt="" loading="lazy" />
                      {:else}
                        <BookOpenIcon class="custom size-6" aria-hidden="true" />
                      {/if}
                    </span>
                    <span class="ui:text-foreground line-clamp-2 px-2.5 pt-2 text-sm font-semibold">{course.title}</span
                    >
                    <span class="ui:text-muted-foreground px-2.5 pb-2.5 text-xs">
                      {$t('office.discover.lessons', { count: course.lessonCount })}
                    </span>
                  </a>
                </li>
              {/each}
            </ul>
          </section>
        {/if}
      {/if}
    </div>
  </Sheet.Content>
</Sheet.Root>

<style>
  .office-discover-row {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    border-radius: 1rem;
    border: 1px solid var(--border, #e5e7eb);
    padding: 0.6rem 0.75rem;
    transition:
      border-color 140ms ease,
      background-color 140ms ease;
  }

  .office-discover-row:hover,
  .office-discover-card:hover {
    border-color: var(--brand-blue, #1859f1);
    background: color-mix(in srgb, var(--brand-blue, #1859f1) 5%, transparent);
  }

  .office-discover-thumb {
    display: flex;
    height: 2.75rem;
    width: 2.75rem;
    flex: none;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    border-radius: 0.75rem;
    background: color-mix(in srgb, var(--brand-blue, #1859f1) 10%, transparent);
    color: var(--brand-blue, #1859f1);
  }

  .office-discover-thumb img,
  .office-discover-cover img {
    height: 100%;
    width: 100%;
    object-fit: cover;
  }

  .office-discover-track {
    margin-top: 0.4rem;
    display: block;
    height: 0.3rem;
    overflow: hidden;
    border-radius: 999px;
    background: var(--muted, #e8ecf3);
  }

  .office-discover-track > span {
    display: block;
    height: 100%;
    border-radius: 999px;
    background: linear-gradient(90deg, var(--brand-blue, #1859f1), var(--brand-cyan, #22c3e6));
  }

  .office-discover-track.is-skill > span {
    background: linear-gradient(90deg, #f59e0b, #f97316);
  }

  .office-discover-track.is-met > span {
    background: #10b981;
  }

  .office-discover-cta {
    display: flex;
    flex: none;
    align-items: center;
    gap: 0.3rem;
    border-radius: 999px;
    background: var(--brand-blue, #1859f1);
    padding: 0.35rem 0.75rem;
    font-size: 0.75rem;
    font-weight: 600;
    color: #fff;
  }

  .office-discover-chip {
    display: inline-flex;
    max-width: 100%;
    align-items: center;
    gap: 0.3rem;
    border-radius: 999px;
    border: 1px solid var(--border, #e5e7eb);
    padding: 0.25rem 0.6rem;
    font-size: 0.75rem;
    color: var(--foreground, #161e38);
  }

  .office-discover-chip:hover {
    border-color: var(--brand-blue, #1859f1);
    color: var(--brand-blue, #1859f1);
  }

  .office-discover-card {
    display: flex;
    height: 100%;
    flex-direction: column;
    overflow: hidden;
    border-radius: 1rem;
    border: 1px solid var(--border, #e5e7eb);
    transition:
      border-color 140ms ease,
      background-color 140ms ease;
  }

  .office-discover-cover {
    display: flex;
    aspect-ratio: 16 / 9;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    background: color-mix(in srgb, var(--brand-blue, #1859f1) 10%, transparent);
    color: var(--brand-blue, #1859f1);
  }
</style>
