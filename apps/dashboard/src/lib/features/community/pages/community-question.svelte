<script lang="ts">
  import { pluralizeLabel } from '$lib/utils/functions/pluralize-label';
  import * as Page from '@cio/ui/base/page';
  import * as Select from '@cio/ui/base/select';
  import * as Avatar from '@cio/ui/base/avatar';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import TrashIcon from '@lucide/svelte/icons/trash';
  import UserIcon from '@lucide/svelte/icons/user';

  import { t } from '$lib/utils/functions/translations';
  import { calDateDiff } from '$lib/utils/functions/date';
  import { Button } from '@cio/ui/base/button';
  import { currentOrg, isOrgAdmin, isOrgTeamMember } from '$lib/utils/store/org';
  import { communityApi } from '$features/community/api/community.svelte';
  import type { TiptapEditor } from '@cio/ui/custom/editor';

  import { profile } from '$lib/utils/store/user';
  import { Vote } from '$features/ui';
  import { InputField } from '@cio/ui/custom/input-field';
  import { TextEditor } from '$features/ui';
  import { CommunityDeleteModal, CommunityCommentItem } from '$features/community/components';
  import { BackButton } from '@cio/ui';
  import type { CommunityQuestionSuccess } from '../utils/types';
  import { untrack } from 'svelte';
  import { ScrollToTop } from '@cio/ui/custom/scroll-to-top';
  import { SafeHtmlContent } from '@cio/ui/custom/safe-html-content';
  import { ReportMenuItem } from '$features/report';
  import * as DropdownMenu from '@cio/ui/base/dropdown-menu';
  import EllipsisVerticalIcon from '@lucide/svelte/icons/ellipsis-vertical';

  interface Props {
    slug: string;
    backHref?: string;
    question?: CommunityQuestionSuccess['data'] | null;
  }

  let { slug, question, backHref }: Props = $props();

  let commentEditor: TiptapEditor | undefined = $state();
  const organizationId = $derived($currentOrg.id);
  const viewerProfileId = $derived($profile.id ?? '');
  const matchesContext = $derived(communityApi.matchesQuestionContext(slug, organizationId, viewerProfileId));
  const canVerifyAnswer = $derived(
    matchesContext && $isOrgTeamMember === true && communityApi.question?.canVerifyAnswer === true
  );
  const verifiedAnswerId = $derived(
    communityApi.question?.comments.find((comment) => comment.id === communityApi.question?.acceptedAnswerId)?.id ?? null
  );
  let voted: {
    question: boolean;
    comment: {
      [key: string]: boolean;
    };
  } = $state({ question: false, comment: {} });
  let deleteQuestionState = $state({
    shouldDelete: false,
    questionId: ''
  });

  $effect(() => {
    const questionSlug = slug;
    const orgId = organizationId;
    const profileId = viewerProfileId;
    if (!questionSlug || !orgId || !profileId) return;

    untrack(() => {
      voted = { question: false, comment: {} };
      deleteQuestionState.shouldDelete = false;
      deleteQuestionState.questionId = '';
      communityApi.openQuestion(questionSlug, orgId, profileId, question);
    });

    return () => communityApi.closeQuestion(questionSlug, orgId, profileId);
  });

  $effect(() => {
    if (!$profile.id || !$currentOrg.id) return;

    communityApi.fetchCoursesForOrg($profile.id, $currentOrg.id);
  });

  function handleVerification(answerId: string) {
    const currentQuestion = communityApi.question;
    if (!canVerifyAnswer || !currentQuestion || communityApi.verificationPending) return;

    const nextAnswerId = verifiedAnswerId === answerId ? null : answerId;
    if (verifiedAnswerId) {
      const confirmation = nextAnswerId
        ? 'community.verification.confirm_replace'
        : 'community.verification.confirm_clear';
      if (!window.confirm(t.get(confirmation))) return;
    }

    void communityApi.verifyAnswer(nextAnswerId);
  }
</script>

<svelte:head>
  <title>{(matchesContext && communityApi.question?.title) || $t('community.ask.question')}</title>
</svelte:head>

<CommunityDeleteModal
  bind:open={communityApi.deleteCommentState.shouldDelete}
  isDeleting={communityApi.isLoading}
  onCancel={() => {
    communityApi.deleteCommentState.shouldDelete = false;
    communityApi.deleteCommentState.commentId = '';
  }}
  onDelete={() => {
    communityApi.deleteComment(communityApi.deleteCommentState.commentId);
  }}
/>

<CommunityDeleteModal
  bind:open={deleteQuestionState.shouldDelete}
  isDeleting={communityApi.isLoading}
  isQuestion={true}
  onCancel={() => {
    deleteQuestionState.shouldDelete = false;
    deleteQuestionState.questionId = '';
  }}
  onDelete={() => {
    if (communityApi.question) {
      communityApi.deleteQuestion(String(communityApi.question.id));
    }
  }}
/>

{#if matchesContext && communityApi.questionUnavailable}
  <div class="mx-auto w-[90%] max-w-3xl space-y-4 py-10">
    {#if backHref}
      <BackButton href={backHref} label={$t('community.ask.go_back')} />
    {/if}
    <p role="status" class="ui:text-muted-foreground">{$t('community.verification.unavailable')}</p>
    <Button variant="outline" onclick={() => communityApi.fetchCommunityQuestion({ slug })}>
      {$t('community.verification.retry')}
    </Button>
  </div>
{:else if !matchesContext || !communityApi.question}
  <div class="mb-3 space-y-2 px-5 py-10">
    <Skeleton class="h-4 w-[25%]" />
    <Skeleton class="h-4 w-full" />
    <Skeleton class="h-80 w-full" />
  </div>
{:else}
  <Page.Root class="mx-auto w-[90%] md:mx-10 md:max-w-3xl lg:mb-20">
    <Page.Header>
      <Page.HeaderContent>
        {#if backHref}
          <BackButton href={backHref} label={$t('community.ask.go_back')} />
        {/if}
        {#if communityApi.isEditMode}
          <div class="flex w-full items-center gap-2">
            <InputField
              bind:value={communityApi.editContent.title}
              className="flex-1"
              errorMessage={communityApi.errors.title}
              isDisabled={communityApi.isEditing}
            />

            <Select.Root type="single" bind:value={communityApi.editContent.courseId} disabled={communityApi.isEditing}>
              <Select.Trigger class="h-full w-30! truncate" disabled={communityApi.isEditing}>
                <span class="truncate">
                  {communityApi.editContent.courseId
                    ? communityApi.courses.find((course) => course.id === communityApi.editContent.courseId)?.title
                    : $t('community.ask.select_course')}
                </span>
              </Select.Trigger>
              <Select.Content>
                {#each communityApi.courses as course (course.id)}
                  <Select.Item value={course.id}>{course.title}</Select.Item>
                {/each}
              </Select.Content>
            </Select.Root>
          </div>
        {:else}
          <div class="flex items-center gap-2">
            <Vote
              value={communityApi.question.votes ?? 0}
              upVote={() => {
                if (voted.question || !communityApi.question) return;
                voted.question = true;
                communityApi.upvotePost({
                  id: Number(communityApi.question.id),
                  isQuestion: true
                });
              }}
              disabled={voted.question}
            />
            <Page.Title>{communityApi.question.title}</Page.Title>
          </div>
          <Page.Subtitle>{$t('community.question.page_subtitle')}</Page.Subtitle>
        {/if}
      </Page.HeaderContent>
      {#if communityApi.question.authorId === $profile.id}
        <Page.Action>
          <Button
            variant="outline"
            loading={communityApi.isEditing}
            onclick={() => {
              if (!communityApi.question) return;

              if (communityApi.isEditMode) {
                communityApi.updateQuestion(Number(communityApi.question.id), communityApi.editContent);
              } else {
                communityApi.enterEditMode(communityApi.question);
              }
            }}
          >
            {communityApi.isEditMode ? $t('community.ask.save') : $t('community.ask.edit')}
          </Button>

          {#if communityApi.isEditMode}
            <Button variant="ghost" disabled={communityApi.isEditing} onclick={() => communityApi.exitEditMode()}>
              {$t('community.ask.cancel')}
            </Button>
          {/if}
        </Page.Action>
      {/if}
    </Page.Header>

    <Page.Body>
      {#snippet child()}
        <div class="my-1 rounded-md border px-1">
          <div class="flex items-center justify-between p-2 leading-none">
            <div class="flex items-center text-black no-underline hover:underline">
              <Avatar.Root class="h-7 w-7">
                {#if communityApi.question?.authorAvatarUrl}
                  <Avatar.Image
                    src={communityApi.question.authorAvatarUrl}
                    alt={communityApi.question?.authorFullname
                      ? communityApi.question.authorFullname
                      : $t('common.user_avatar_alt')}
                  />
                {/if}
                <Avatar.Fallback>
                  <UserIcon class="ui:text-muted-foreground size-3.5" />
                </Avatar.Fallback>
              </Avatar.Root>
              <p class="ml-2 text-sm dark:text-white">{communityApi.question?.authorFullname}</p>
              <p class="ml-2 text-sm text-gray-500 dark:text-white">
                {communityApi.question?.createdAt ? calDateDiff(communityApi.question.createdAt) : ''}
              </p>
            </div>
            <DropdownMenu.Root>
              <DropdownMenu.Trigger
                class="flex h-8 w-8 items-center justify-center rounded-md hover:bg-gray-100 dark:hover:bg-neutral-700"
                aria-label={$t('community.verification.question_actions')}
              >
                <EllipsisVerticalIcon class="size-4" />
              </DropdownMenu.Trigger>
              <DropdownMenu.Content align="end">
                {#if communityApi.question?.authorId === $profile.id || $isOrgAdmin}
                  <DropdownMenu.Item
                    class="text-destructive focus:text-destructive"
                    onclick={() => {
                      if (!communityApi.question) return;

                      deleteQuestionState.shouldDelete = true;
                      deleteQuestionState.questionId = String(communityApi.question.id);
                    }}
                  >
                    <TrashIcon class="mr-2 size-3.5" />
                    <span>{$t('community.delete.question')}</span>
                  </DropdownMenu.Item>
                {/if}
                {#if communityApi.question.authorId !== $profile.id}
                  <ReportMenuItem targetType="community_question" targetId={communityApi.question.id} />
                {/if}
              </DropdownMenu.Content>
            </DropdownMenu.Root>
          </div>
          {#if communityApi.isEditMode}
            <div class="my-2">
              <TextEditor
                placeholder={$t('community.ask.give')}
                content={communityApi.editContent.body}
                onChange={(content) => (communityApi.editContent.body = content)}
              />
            </div>
          {:else}
            <section class="prose prose-sm sm:prose p-2">
              <SafeHtmlContent content={communityApi.question?.body ?? ''} />
            </section>
          {/if}
        </div>

        <div class="my-3 space-y-1">
          <h2 class="font-semibold">
            {pluralizeLabel($t('community.answers'), communityApi.question?.comments.length ?? 0)}
          </h2>
          {#if canVerifyAnswer}
            <p class="ui:text-muted-foreground text-sm">{$t('community.verification.guidance')}</p>
          {/if}
          {#if canVerifyAnswer && communityApi.verificationPending}
            <p role="status" class="ui:text-muted-foreground text-sm">{$t('community.verification.saving')}</p>
          {/if}
        </div>

        {#if !!communityApi.question?.comments?.length}
          <div class="space-y-2">
            {#each communityApi.question?.comments as commentItem (commentItem.id)}
              <CommunityCommentItem
                comment={commentItem}
                isVoted={!!voted.comment[commentItem.id]}
                isValidAnswer={verifiedAnswerId === commentItem.id}
                hasVerifiedAnswer={verifiedAnswerId !== null}
                verificationPending={communityApi.verificationPending}
                onVerify={canVerifyAnswer ? () => handleVerification(commentItem.id) : undefined}
                isAuthorOrAdmin={commentItem.author?.id === $profile.id || $isOrgAdmin === true}
                canReport={commentItem.author?.id !== $profile.id}
                upVote={() => {
                  if (voted.comment[commentItem.id]) return;

                  voted.comment[commentItem.id] = true;

                  communityApi.upvotePost({
                    id: commentItem.id,
                    isQuestion: false
                  });
                }}
                onDelete={() => {
                  console.log('deleting commentItem', commentItem);
                  communityApi.deleteCommentState.shouldDelete = true;
                  communityApi.deleteCommentState.commentId = commentItem.id;
                }}
              />
            {/each}
          </div>
        {/if}

        <hr />

        <div class="mt-4">
          <TextEditor
            placeholder={$t('community.ask.give')}
            class="h-48!"
            content={communityApi.comment}
            onChange={(content) => (communityApi.comment = content)}
            onReady={(editor) => (commentEditor = editor)}
          />

          <div class="mt-2 flex justify-end">
            <Button
              onclick={() => {
                console.log('comment', communityApi.comment);
                console.log('question', communityApi.question);
                if (communityApi.question) {
                  communityApi.createComment(Number(communityApi.question.id), () => {
                    commentEditor?.commands?.clearContent?.();
                  });
                }
              }}
              loading={communityApi.isCommenting}
            >
              {$t('community.ask.comment')}
            </Button>
          </div>
        </div>
      {/snippet}
    </Page.Body>
  </Page.Root>
  <ScrollToTop label={$t('common.scroll_to_top')} />
{/if}
