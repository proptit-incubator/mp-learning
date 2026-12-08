<script lang="ts">
  import { MediaQuery } from 'svelte/reactivity';
  import * as Breadcrumb from '@cio/ui/base/breadcrumb';
  import * as Drawer from '@cio/ui/base/drawer';
  import * as DropdownMenu from '@cio/ui/base/dropdown-menu';
  import { buttonVariants } from '@cio/ui/base/button';
  import { page } from '$app/state';
  import { currentOrg } from '$lib/utils/store/org';
  import { t } from '$lib/utils/functions/translations';
  import { getLmsNavigationItems } from './lms-navigation';
  import { generateLmsBreadcrumbs } from './lms-breadcrumb';
  import { currentCommunityQuestion } from '$features/community/utils/store';

  const navItems = $derived(getLmsNavigationItems($currentOrg, $t, page.url.pathname));

  // Get breadcrumb title from store for LMS community posts
  const breadcrumbTitle = $derived(
    page.url.pathname.startsWith('/lms/explore/') ? page.data.breadcrumb : $currentCommunityQuestion.title
  );

  const breadcrumbs = $derived(
    generateLmsBreadcrumbs(
      page.url.pathname,
      page.url.search,
      navItems,
      $t,
      breadcrumbTitle ? { breadcrumb: breadcrumbTitle } : undefined
    )
  );

  let open = $state(false);

  const isDesktop = new MediaQuery('(min-width: 768px)');
  const ITEMS_TO_DISPLAY = $derived(isDesktop.current ? 2 : 1);
</script>

<Breadcrumb.Root>
  <Breadcrumb.List class="flex-nowrap! overflow-hidden">
    <Breadcrumb.Item class="min-w-0">
      {#if breadcrumbs.length > 0}
        <Breadcrumb.Link href="/lms" class="ui:text-muted-foreground truncate">
          {$t('mp_learning.context_learner')}
        </Breadcrumb.Link>
      {:else}
        <Breadcrumb.Page class="truncate">{$t('mp_learning.context_learner')}</Breadcrumb.Page>
      {/if}
    </Breadcrumb.Item>
    {#if breadcrumbs.length > 0}
      <Breadcrumb.Separator />
      {#if breadcrumbs.length > ITEMS_TO_DISPLAY}
        <!-- Show ellipsis for hidden items -->
        <Breadcrumb.Item class="min-w-0">
          {#if isDesktop.current}
            <DropdownMenu.Root bind:open>
              <DropdownMenu.Trigger class="flex items-center gap-1" aria-label={$t('ui_shell.breadcrumbs.toggle_menu')}>
                <Breadcrumb.Ellipsis class="size-4" />
              </DropdownMenu.Trigger>
              <DropdownMenu.Content align="start">
                {#each breadcrumbs.slice(0, -ITEMS_TO_DISPLAY) as breadcrumb, i (i)}
                  <DropdownMenu.Item>
                    <a href={breadcrumb.href ? breadcrumb.href : '##'}>
                      {breadcrumb.label}
                    </a>
                  </DropdownMenu.Item>
                {/each}
              </DropdownMenu.Content>
            </DropdownMenu.Root>
          {:else}
            <Drawer.Root bind:open>
              <Drawer.Trigger aria-label={$t('ui_shell.breadcrumbs.toggle_menu')}>
                <Breadcrumb.Ellipsis class="size-4" />
              </Drawer.Trigger>
              <Drawer.Content>
                <Drawer.Header class="text-start">
                  <Drawer.Title>{$t('ui_shell.breadcrumbs.navigate_to')}</Drawer.Title>
                  <Drawer.Description>{$t('ui_shell.breadcrumbs.navigate_description')}</Drawer.Description>
                </Drawer.Header>
                <div class="grid gap-1 px-4">
                  {#each breadcrumbs.slice(0, -ITEMS_TO_DISPLAY) as breadcrumb, i (i)}
                    <a href={breadcrumb.href ? breadcrumb.href : '##'} class="py-1 text-sm">
                      {breadcrumb.label}
                    </a>
                  {/each}
                </div>
                <Drawer.Footer class="pt-4">
                  <Drawer.Close class={buttonVariants({ variant: 'outline' })}>{$t('whats_new.close')}</Drawer.Close>
                </Drawer.Footer>
              </Drawer.Content>
            </Drawer.Root>
          {/if}
        </Breadcrumb.Item>
        <Breadcrumb.Separator />
      {/if}

      <!-- Show last ITEMS_TO_DISPLAY items (or all if <= ITEMS_TO_DISPLAY) -->
      {#each breadcrumbs.slice(-ITEMS_TO_DISPLAY) as breadcrumb, index (breadcrumb.label)}
        <Breadcrumb.Item class="min-w-0">
          {@const isLast = index === breadcrumbs.slice(-ITEMS_TO_DISPLAY).length - 1}
          {#if !isLast}
            <Breadcrumb.Link href={breadcrumb.href} class="max-w-20 truncate md:max-w-none">
              {breadcrumb.label}
            </Breadcrumb.Link>
            <Breadcrumb.Separator />
          {:else}
            <Breadcrumb.Page class="max-w-20 truncate md:max-w-none">
              {breadcrumb.label}
            </Breadcrumb.Page>
          {/if}
        </Breadcrumb.Item>
      {/each}
    {/if}
  </Breadcrumb.List>
</Breadcrumb.Root>
