<script lang="ts">
  import SendIcon from '@lucide/svelte/icons/send';
  import {
    OFFICE_LIVE_CHAT_MAX_LENGTH,
    OFFICE_LIVE_EMOTES,
    type OfficeLiveEmote
  } from '@cio/utils/functions/office-live';

  import { t } from '$lib/utils/functions/translations';

  import type { OfficeChatLine, OfficeLiveStatus } from '../api/office-live.svelte';
  import { OFFICE_EMOTE_GLYPHS } from '../utils/office-utils';

  interface Props {
    lines: OfficeChatLine[];
    status: OfficeLiveStatus;
    selfId: string | null;
    onlineCount: number;
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
    onSend: (text: string) => boolean;
    onEmote: (emote: OfficeLiveEmote) => void;
  }

  let { lines, status, selfId, onlineCount, isOpen, onOpenChange, onSend, onEmote }: Props = $props();

  const VISIBLE_WHEN_CLOSED = 4;
  const FRESH_MS = 12_000;

  let draft = $state('');
  let input = $state<HTMLInputElement | null>(null);
  let log = $state<HTMLOListElement | null>(null);
  let now = $state(Date.now());

  const shown = $derived(isOpen ? lines : lines.slice(-VISIBLE_WHEN_CLOSED).filter((line) => now - line.at < FRESH_MS));

  $effect(() => {
    const timer = setInterval(() => (now = Date.now()), 2000);

    return () => clearInterval(timer);
  });

  $effect(() => {
    if (isOpen) input?.focus();
  });

  $effect(() => {
    if (lines.length && log) log.scrollTop = log.scrollHeight;
  });

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!draft.trim()) {
      onOpenChange(false);

      return;
    }

    if (onSend(draft)) draft = '';
  }

  function handleKeydown(event: KeyboardEvent) {
    event.stopPropagation();
    if (event.key === 'Escape') onOpenChange(false);
  }
</script>

<section class="office-chat" class:is-open={isOpen} aria-label={$t('office.chat.label')} data-testid="office-chat">
  <ol bind:this={log} class="office-chat-log" aria-live="polite">
    {#each shown as line (line.key)}
      <li class="office-chat-line" data-testid="office-chat-line">
        <span class="office-chat-name" class:is-me={line.playerId === selfId}>{line.name}</span>
        {#if line.emote}
          <span aria-label={$t(`office.chat.emotes.${line.emote}`)}>{OFFICE_EMOTE_GLYPHS[line.emote]}</span>
        {:else}
          <span>{line.text}</span>
        {/if}
      </li>
    {/each}
  </ol>

  {#if isOpen}
    <div class="flex gap-1 px-1 pb-1.5">
      {#each OFFICE_LIVE_EMOTES as emote (emote)}
        <button
          type="button"
          class="office-chat-emote"
          aria-label={$t(`office.chat.emotes.${emote}`)}
          data-testid="office-emote-{emote}"
          onclick={() => onEmote(emote)}
        >
          {OFFICE_EMOTE_GLYPHS[emote]}
        </button>
      {/each}
    </div>
    <form class="flex items-center gap-1.5" onsubmit={submit}>
      <input
        bind:this={input}
        bind:value={draft}
        class="office-chat-input"
        maxlength={OFFICE_LIVE_CHAT_MAX_LENGTH}
        placeholder={$t('office.chat.placeholder')}
        aria-label={$t('office.chat.placeholder')}
        autocomplete="off"
        onblur={() => {
          if (!draft.trim()) onOpenChange(false);
        }}
        data-testid="office-chat-input"
        onkeydown={handleKeydown}
      />
      <button type="submit" class="office-chat-send" aria-label={$t('office.chat.send')} data-testid="office-chat-send">
        <SendIcon class="custom size-4" aria-hidden="true" />
      </button>
    </form>
  {:else}
    <button type="button" class="office-chat-open" data-testid="office-chat-open" onclick={() => onOpenChange(true)}>
      <span class="office-chat-dot" data-status={status} aria-hidden="true"></span>
      {#if status === 'online'}
        {$t('office.chat.open', { count: onlineCount })}
      {:else}
        {$t('office.chat.connecting')}
      {/if}
      <kbd class="ml-auto text-[0.62rem] font-bold text-white/50" aria-hidden="true">Enter</kbd>
    </button>
  {/if}
</section>

<style>
  .office-chat {
    display: flex;
    width: min(21rem, 92vw);
    flex-direction: column;
    gap: 0.35rem;
    color: #fff;
  }

  .office-chat.is-open {
    border-radius: 1.1rem;
    border: 1px solid rgb(255 255 255 / 0.12);
    background: rgb(15 22 48 / 0.82);
    padding: 0.6rem;
    box-shadow: 0 10px 30px rgb(10 16 40 / 0.28);
    backdrop-filter: blur(10px);
  }

  .office-chat-log {
    display: flex;
    max-height: 5.6rem;
    flex-direction: column;
    gap: 0.2rem;
    overflow: hidden;
  }

  .is-open .office-chat-log {
    max-height: 11rem;
    overflow-y: auto;
    padding: 0 0.15rem 0.3rem;
  }

  .office-chat-line {
    width: fit-content;
    max-width: 100%;
    border-radius: 0.7rem;
    background: rgb(15 22 48 / 0.62);
    padding: 0.2rem 0.55rem;
    font-size: 0.8rem;
    line-height: 1.35;
    overflow-wrap: anywhere;
    backdrop-filter: blur(6px);
  }

  .is-open .office-chat-line {
    background: transparent;
    padding: 0.05rem 0.15rem;
    backdrop-filter: none;
  }

  .office-chat-name {
    margin-right: 0.3rem;
    font-weight: 700;
    color: #7fd8f2;
  }

  .office-chat-name.is-me {
    color: #ffd27a;
  }

  .office-chat-input {
    min-width: 0;
    flex: 1;
    border-radius: 999px;
    border: 1px solid rgb(255 255 255 / 0.18);
    background: rgb(255 255 255 / 0.1);
    padding: 0.4rem 0.8rem;
    font-size: 0.82rem;
    color: #fff;
    outline: none;
  }

  .office-chat-input::placeholder {
    color: rgb(255 255 255 / 0.5);
  }

  .office-chat-input:focus-visible {
    border-color: #7fd8f2;
  }

  .office-chat-send,
  .office-chat-emote {
    display: flex;
    height: 2rem;
    width: 2rem;
    flex: none;
    align-items: center;
    justify-content: center;
    border-radius: 999px;
    background: rgb(255 255 255 / 0.12);
    font-size: 1rem;
  }

  .office-chat-send {
    background: linear-gradient(140deg, #1859f1, #22a8e6);
  }

  .office-chat-emote:hover {
    background: rgb(255 255 255 / 0.24);
  }

  .office-chat-open {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    border-radius: 999px;
    border: 1px solid rgb(255 255 255 / 0.12);
    background: rgb(15 22 48 / 0.72);
    padding: 0.4rem 0.8rem;
    font-size: 0.78rem;
    backdrop-filter: blur(10px);
  }

  .office-chat-open:hover {
    background: rgb(15 22 48 / 0.9);
  }

  .office-chat-dot {
    height: 0.5rem;
    width: 0.5rem;
    border-radius: 999px;
    background: #f59e0b;
  }

  .office-chat-dot[data-status='online'] {
    background: #34d399;
  }

  .office-chat-send:focus-visible,
  .office-chat-emote:focus-visible,
  .office-chat-open:focus-visible {
    outline: 2px solid #7fd8f2;
    outline-offset: 2px;
  }
</style>
