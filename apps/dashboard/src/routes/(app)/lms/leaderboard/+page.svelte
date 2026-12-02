<script lang="ts">
  import { LeaderboardPage } from '$features/learning-stats/pages';
  import { t } from '$lib/utils/functions/translations';
  import * as Page from '@cio/ui/base/page';
</script>

<svelte:head>
  <title>{$t('learning_stats.leaderboard.title')} · MP Learning</title>
</svelte:head>

<Page.Root class="w-full">
  <Page.Header>
    <Page.HeaderContent>
      <Page.Eyebrow>{$t('lms_navigation.group_achievements')}</Page.Eyebrow>
      <Page.Title>{$t('learning_stats.leaderboard.card_title')}</Page.Title>
      <Page.Subtitle>{$t('learning_stats.leaderboard.subtitle')}</Page.Subtitle>
    </Page.HeaderContent>
  </Page.Header>
  <Page.Body>
    {#snippet child()}
      <LeaderboardPage />
    {/snippet}
  </Page.Body>
</Page.Root>
