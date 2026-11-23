<script lang="ts">
  import { Button } from '@cio/ui/base/button';

  import { profileApi } from '$features/auth/api/profile.svelte';
  import { LANGUAGE } from '$lib/utils/constants/translation';
  import { selectedLocale, t, type SupportedLocale } from '$lib/utils/functions/translations';

  const locales = Object.keys(LANGUAGE) as SupportedLocale[];
</script>

<div class="flex items-center justify-between gap-8">
  <p>{$t('settings.tabs.language_tab')}</p>

  <div class="flex items-center gap-1">
    {#each locales as locale (locale)}
      <Button
        size="xs"
        variant={$selectedLocale === locale ? 'secondary' : 'ghost'}
        title={LANGUAGE[locale]}
        aria-label={LANGUAGE[locale]}
        aria-pressed={$selectedLocale === locale}
        onclick={() => profileApi.updateLocale(locale)}
      >
        {locale.toUpperCase()}
      </Button>
    {/each}
  </div>
</div>
