<script lang="ts">
  import TrashIcon from '@lucide/svelte/icons/trash';
  import EllipsisVerticalIcon from '@lucide/svelte/icons/ellipsis-vertical';
  import * as DropdownMenu from '@cio/ui/base/dropdown-menu';
  import { UserAvatar } from '@cio/ui/custom/user-avatar';
  import { calDateDiff } from '$lib/utils/functions/date';
  import { Vote } from '$features/ui';
  import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
  import { Button } from '@cio/ui/base/button';
  import { SafeHtmlContent } from '@cio/ui/custom/safe-html-content';
  import { ReportMenuItem } from '$features/report';
  import { t } from '$lib/utils/functions/translations';

  interface CommentAuthor {
    id: number | string | null;
    fullname?: string | null;
    avatarUrl?: string | null;
  }

  interface CommentItem {
    id: string;
    votes?: number | null;
    body: string | null;
    createdAt?: string | null;
    author?: CommentAuthor | null;
  }

  interface Props {
    comment: CommentItem;
    isVoted?: boolean | null;
    isValidAnswer?: boolean;
    hasVerifiedAnswer?: boolean;
    verificationPending?: boolean;
    onVerify?: () => void;
    isAuthorOrAdmin: boolean;
    canReport?: boolean;
    upVote: () => void;
    onDelete: () => void;
  }

  let {
    comment,
    isVoted,
    isValidAnswer = false,
    hasVerifiedAnswer = false,
    verificationPending = false,
    onVerify,
    isAuthorOrAdmin,
    canReport = false,
    upVote,
    onDelete
  }: Props = $props();
</script>

<div class="flex items-start px-1">
  <Vote value={comment.votes ?? 0} {upVote} disabled={isVoted ?? false} />
  <div
    class="min-w-0 flex-1 rounded-lg border {isValidAnswer ? 'ui:border-primary ui:bg-primary/5' : 'ui:border-border'}"
    data-testid="community-answer"
  >
    {#if isValidAnswer}
      <div
        class="ui:text-primary flex items-center gap-2 px-3 pt-3 text-sm font-semibold"
        role="status"
        data-testid="community-verified-answer"
      >
        <CircleCheckIcon class="size-4 shrink-0" aria-hidden="true" />
        {$t('community.verification.badge')}
      </div>
    {/if}
    <header class="flex items-center justify-between p-2 leading-none">
      <div class="flex min-w-0 flex-wrap items-center gap-y-1 text-black">
        <UserAvatar
          src={comment.author?.avatarUrl}
          alt={comment.author?.fullname ?? $t('common.user_avatar_alt')}
          class="size-7"
        />

        <p class="ml-2 text-sm dark:text-white">{comment.author?.fullname}</p>

        <p class="ui:text-muted-foreground ml-2 text-sm">
          {comment.createdAt ? calDateDiff(comment.createdAt) : ''}
        </p>
      </div>

      <div class="flex shrink-0 items-center gap-1">
        {#if isAuthorOrAdmin || canReport}
          <DropdownMenu.Root>
            <DropdownMenu.Trigger
              class="flex h-8 w-8 items-center justify-center rounded-md hover:bg-gray-100 dark:hover:bg-neutral-700"
              aria-label={$t('community.verification.answer_actions')}
            >
              <EllipsisVerticalIcon class="size-4" />
            </DropdownMenu.Trigger>
            <DropdownMenu.Content align="end">
              {#if isAuthorOrAdmin}
                <DropdownMenu.Item class="text-destructive focus:text-destructive" onclick={onDelete}>
                  <TrashIcon class="mr-2 size-3.5" />
                  <span>{$t('community.delete.comment')}</span>
                </DropdownMenu.Item>
              {/if}
              {#if canReport}
                <ReportMenuItem targetType="community_answer" targetId={comment.id} />
              {/if}
            </DropdownMenu.Content>
          </DropdownMenu.Root>
        {/if}
      </div>
    </header>
    <article class="prose prose-sm sm:prose break-words p-2">
      <SafeHtmlContent content={comment.body ?? ''} />
    </article>
    {#if onVerify}
      <div class="flex flex-wrap items-center gap-2 px-2 pb-3">
        <Button
          variant={isValidAnswer ? 'outline' : 'secondary'}
          class="min-h-11 max-w-full whitespace-normal text-left aria-disabled:opacity-50"
          aria-disabled={verificationPending}
          testId={isValidAnswer ? 'community-unverify-answer' : 'community-verify-answer'}
          onclick={() => {
            if (!verificationPending) onVerify?.();
          }}
        >
          {isValidAnswer
            ? $t('community.verification.clear')
            : hasVerifiedAnswer
              ? $t('community.verification.replace')
              : $t('community.verification.mark')}
        </Button>
      </div>
    {/if}
  </div>
</div>
